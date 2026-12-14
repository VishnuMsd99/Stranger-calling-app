import crypto from 'node:crypto';
import { AppDatabase, db } from '../db/adapter';
import { UserRow } from '../types';
import { getPlatformSettings } from './settings';

/**
 * Computes Indian Income Tax TDS on host payouts:
 * - No valid PAN -> 20% penal TDS under Section 206AA
 * - With PAN & cumulative FY payouts > ₹30,000 -> 10% TDS under Section 194J
 * - Below ₹30,000 threshold with valid PAN -> ₹0 TDS
 */
export function calculateHostTdsPaise(params: {
  grossPaise: number;
  cumulativeFyGrossPaise: number;
  hasPan: boolean;
}): { tdsPaise: number; netPaise: number; ratePercent: number } {
  if (!params.hasPan) {
    const tdsPaise = Math.round(params.grossPaise * 0.2);
    return { tdsPaise, netPaise: params.grossPaise - tdsPaise, ratePercent: 20 };
  }

  const thresholdPaise = 3_000_000; // ₹30,000
  const newTotal = params.cumulativeFyGrossPaise + params.grossPaise;
  if (newTotal > thresholdPaise) {
    const tdsPaise = Math.round(params.grossPaise * 0.1);
    return { tdsPaise, netPaise: params.grossPaise - tdsPaise, ratePercent: 10 };
  }

  return { tdsPaise: 0, netPaise: params.grossPaise, ratePercent: 0 };
}

export async function requestHostPayout(
  params: {
    hostId: string;
    amountPaise: number;
  },
  database: AppDatabase = db
): Promise<{
  payoutId: string;
  grossPaise: number;
  tdsPaise: number;
  netPaise: number;
  tdsRatePercent: number;
}> {
  const settings = await getPlatformSettings(database);
  const amountPaise = Math.round(params.amountPaise);
  const now = new Date().toISOString();

  return database.withTransaction(async (tx) => {
    const host = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [params.hostId]);
    if (!host) throw new Error('Host not found');
    if (host.gender !== 'FEMALE' || !host.is_verified_host) {
      throw new Error('Only KYC-verified female hosts can request earnings payouts');
    }
    if (amountPaise < settings.minPayoutPaise) {
      throw new Error(`Minimum withdrawal is ₹${(settings.minPayoutPaise / 100).toFixed(0)}`);
    }
    if (host.host_earnings_paise < amountPaise) {
      throw new Error('Insufficient host earnings balance');
    }

    const kyc = await tx.queryOne<{ pan_number: string | null; upi_id: string }>(
      "SELECT pan_number, upi_id FROM host_verifications WHERE user_id = $1 AND status = 'APPROVED' ORDER BY created_at DESC LIMIT 1",
      [host.id]
    );
    if (!kyc?.upi_id) {
      throw new Error('Approved UPI / bank KYC record is required before withdrawal');
    }

    const prevSumRow = await tx.queryOne<{ total: number | string | null }>(
      "SELECT SUM(gross_paise) as total FROM payout_requests WHERE host_id = $1 AND status IN ('PENDING', 'PAID')",
      [host.id]
    );
    const cumulativeFyGrossPaise = Number(prevSumRow?.total ?? 0);
    const hasPan = Boolean(kyc.pan_number && /^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(kyc.pan_number.trim()));

    const tds = calculateHostTdsPaise({
      grossPaise: amountPaise,
      cumulativeFyGrossPaise,
      hasPan,
    });

    const payoutId = crypto.randomUUID();
    await tx.execute('UPDATE users SET host_earnings_paise = host_earnings_paise - $1 WHERE id = $2', [
      amountPaise,
      host.id,
    ]);

    await tx.execute(
      `INSERT INTO payout_requests (
        id, host_id, gross_paise, tds_paise, net_paise, pan_provided, upi_id, status, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING', $8)`,
      [payoutId, host.id, amountPaise, tds.tdsPaise, tds.netPaise, hasPan ? 1 : 0, kyc.upi_id, now]
    );

    await tx.execute(
      `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
       VALUES ($1, $2, 'HOST_EARNING', 'PAYOUT_DEBIT', $3, $4, $5, $6)`,
      [
        crypto.randomUUID(),
        host.id,
        -amountPaise,
        payoutId,
        `Payout request to ${kyc.upi_id} (TDS ${tds.ratePercent}%)`,
        now,
      ]
    );

    return {
      payoutId,
      grossPaise: amountPaise,
      tdsPaise: tds.tdsPaise,
      netPaise: tds.netPaise,
      tdsRatePercent: tds.ratePercent,
    };
  });
}
