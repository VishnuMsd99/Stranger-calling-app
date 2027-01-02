import crypto from 'node:crypto';
import { AppDatabase, db } from '../db/adapter';
import { CallType, UserRow } from '../types';
import { getPlatformSettings } from './settings';

export interface CallRow {
  id: string;
  caller_id: string;
  callee_id: string;
  call_type: CallType;
  match_mode: 'ROULETTE' | 'DIRECT';
  language: string;
  room_name: string;
  status: 'RINGING' | 'ACTIVE' | 'ENDED' | 'KILLED' | 'MISSED';
  started_at: string;
  billing_started_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  billable_seconds: number;
  dark_screen_paused_seconds: number;
  coins_charged: number;
  host_earned_paise: number;
  caller_reveal_consent: number;
  callee_reveal_consent: number;
  end_reason: string | null;
}

export interface HeartbeatBillingResult {
  callId: string;
  durationSeconds: number;
  billableSeconds: number;
  inFreeVibeCheck: boolean;
  darkScreenPaused: boolean;
  coinsChargedThisTick: number;
  totalCoinsCharged: number;
  callerCoinBalance: number;
  hostEarnedPaiseTotal: number;
  estimatedRemainingSeconds: number;
  lowBalanceWarning: boolean;
  shouldTerminate: boolean;
  terminateReason?: string;
}

/**
 * Verified female host payout rate in integer paise per billed minute:
 * - Video call: configurable (default ₹16/min = 1600 paise/min) across all 24 hours.
 * - Audio call: configurable (default ₹5/min = 500 paise/min) during 00:00–05:59 IST;
 *   default ₹4/min (400 paise/min) otherwise.
 */
export function getHostPayoutPaisePerMin(
  callType: string,
  nowMs: number = Date.now(),
  rates?: {
    audioHostDayPaisePerMin?: number;
    audioHostNightPaisePerMin?: number;
    videoHostPaisePerMin?: number;
  }
): number {
  if (callType === 'VIDEO') {
    return rates?.videoHostPaisePerMin ?? 1600;
  }
  const istHour = new Date(nowMs + 330 * 60_000).getUTCHours();
  return istHour >= 0 && istHour < 6
    ? (rates?.audioHostNightPaisePerMin ?? 500)
    : (rates?.audioHostDayPaisePerMin ?? 400);
}

/**
 * Processes a 15-second (or arbitrary delta) call heartbeat with:
 * - Free 15s Vibe Check grace period (no coin deducted in first 15s)
 * - Anti-Dark-Screen auto-pause (no billing while callee's camera is dark/covered)
 * - Atomic coin debit + host INR reward credit inside DB transaction
 */
export async function processCallHeartbeat(
  params: {
    callId: string;
    actorUserId: string;
    deltaSeconds: number;
    isDarkScreenPaused?: boolean;
    nowMs?: number;
  },
  database: AppDatabase = db
): Promise<HeartbeatBillingResult> {
  const settings = await getPlatformSettings(database);
  const delta = Math.max(1, Math.min(60, Math.round(params.deltaSeconds)));
  const effectiveNowMs = params.nowMs ?? Date.now();
  const now = new Date(effectiveNowMs).toISOString();

  return database.withTransaction(async (tx) => {
    const call = await tx.queryOne<CallRow>('SELECT * FROM calls WHERE id = $1', [params.callId]);
    if (!call) {
      throw new Error('Call not found');
    }
    if (call.caller_id !== params.actorUserId && call.callee_id !== params.actorUserId) {
      throw new Error('Not a participant in this call');
    }
    if (call.status === 'RINGING') {
      const caller = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [call.caller_id]);
      return {
        callId: call.id,
        durationSeconds: 0,
        billableSeconds: 0,
        inFreeVibeCheck: true,
        darkScreenPaused: false,
        coinsChargedThisTick: 0,
        totalCoinsCharged: 0,
        callerCoinBalance: Number(caller?.coin_balance ?? 0),
        hostEarnedPaiseTotal: call.host_earned_paise,
        estimatedRemainingSeconds: 0,
        lowBalanceWarning: false,
        shouldTerminate: false,
      };
    }
    if (call.status !== 'ACTIVE') {
      const caller = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [call.caller_id]);
      return {
        callId: call.id,
        durationSeconds: call.duration_seconds,
        billableSeconds: call.billable_seconds,
        inFreeVibeCheck: false,
        darkScreenPaused: false,
        coinsChargedThisTick: 0,
        totalCoinsCharged: call.coins_charged,
        callerCoinBalance: Number(caller?.coin_balance ?? 0),
        hostEarnedPaiseTotal: call.host_earned_paise,
        estimatedRemainingSeconds: 0,
        lowBalanceWarning: false,
        shouldTerminate: true,
        terminateReason: call.end_reason || 'CALL_ALREADY_ENDED',
      };
    }

    const caller = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [call.caller_id]);
    const callee = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [call.callee_id]);
    if (!caller || !callee) {
      throw new Error('Call participants missing');
    }

    let wallElapsed = call.duration_seconds + delta;
    if (params.nowMs === undefined && call.started_at) {
      const startMs = new Date(call.started_at).getTime();
      if (Number.isFinite(startMs) && effectiveNowMs >= startMs) {
        wallElapsed = Math.max(0, Math.floor((effectiveNowMs - startMs) / 1000));
      }
    }
    const newDuration = Math.max(call.duration_seconds, wallElapsed);
    const effectiveDelta = Math.max(0, newDuration - call.duration_seconds);
    const isDarkPaused = Boolean(params.isDarkScreenPaused && call.call_type === 'VIDEO');
    const newDarkPausedSeconds = call.dark_screen_paused_seconds + (isDarkPaused ? effectiveDelta : 0);

    // Effective active seconds excluding dark-screen pauses
    const prevEffectiveActive = Math.max(0, call.duration_seconds - call.dark_screen_paused_seconds);
    const prevBillableSeconds = Math.max(0, prevEffectiveActive - settings.freeVibeCheckSeconds);
    const effectiveActiveSeconds = Math.max(0, newDuration - newDarkPausedSeconds);
    const inFreeVibeCheck = effectiveActiveSeconds <= settings.freeVibeCheckSeconds;
    const newBillableSeconds = Math.max(0, effectiveActiveSeconds - settings.freeVibeCheckSeconds);
    const billableDelta = Math.max(0, newBillableSeconds - prevBillableSeconds);

    // Male pays regardless of who dialed; verified female host earns INR payout!
    const payer = caller.gender === 'MALE' ? caller : callee.gender === 'MALE' ? callee : null;
    const earner =
      callee.gender === 'FEMALE' && callee.is_verified_host
        ? callee
        : caller.gender === 'FEMALE' && caller.is_verified_host
          ? caller
          : null;
    const callerPays = Boolean(payer);
    const ratePerMin = call.call_type === 'VIDEO' ? settings.videoCoinsPerMin : settings.audioCoinsPerMin;

    // Exact incremental per-second billing past the free vibe check window (no retroactive rate jump on Audio->Video switch)
    const coinsDueThisTick = callerPays
      ? Math.max(
          0,
          Math.floor((newBillableSeconds * ratePerMin) / 60) -
            Math.floor((prevBillableSeconds * ratePerMin) / 60)
        )
      : 0;
    const hostPaisePerMin = getHostPayoutPaisePerMin(call.call_type, effectiveNowMs, settings);

    let coinsChargedThisTick = 0;
    let hostPaiseThisTick = 0;
    let paidBillableSecondsEnd = newBillableSeconds;
    let updatedBalance = Number(payer?.coin_balance ?? caller.coin_balance);
    let shouldTerminate = false;
    let terminateReason: string | undefined;

    if (coinsDueThisTick > 0 && payer) {
      if (updatedBalance < coinsDueThisTick) {
        paidBillableSecondsEnd = prevBillableSeconds;
        if (updatedBalance > 0) {
          coinsChargedThisTick = updatedBalance;
          updatedBalance = 0;

          await tx.execute('UPDATE users SET coin_balance = 0 WHERE id = $1', [payer.id]);
          await tx.execute(
            `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
             VALUES ($1, $2, 'COIN', 'CALL_DEBIT', $3, $4, $5, $6)`,
            [
              crypto.randomUUID(),
              payer.id,
              -coinsChargedThisTick,
              call.id,
              `${call.call_type} call final balance charge`,
              now,
            ]
          );

          paidBillableSecondsEnd = Math.min(
            newBillableSeconds,
            prevBillableSeconds + Math.floor((billableDelta * coinsChargedThisTick) / coinsDueThisTick)
          );
          if (earner) {
            const paidBillableExact = prevBillableSeconds + (billableDelta * coinsChargedThisTick) / coinsDueThisTick;
            hostPaiseThisTick = Math.max(
              0,
              Math.floor((paidBillableExact * hostPaisePerMin) / 60) -
                Math.floor((prevBillableSeconds * hostPaisePerMin) / 60)
            );
            if (hostPaiseThisTick > 0) {
              await tx.execute('UPDATE users SET host_earnings_paise = host_earnings_paise + $1 WHERE id = $2', [
                hostPaiseThisTick,
                earner.id,
              ]);
              await tx.execute(
                `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
                 VALUES ($1, $2, 'HOST_EARNING', 'HOST_CALL_CREDIT', $3, $4, $5, $6)`,
                [
                  crypto.randomUUID(),
                  earner.id,
                  hostPaiseThisTick,
                  call.id,
                  `Listener reward for ${call.call_type.toLowerCase()} call`,
                  now,
                ]
              );
            }
          }
        }
        shouldTerminate = true;
        terminateReason = 'INSUFFICIENT_COINS';
      } else {
        updatedBalance -= coinsDueThisTick;
        coinsChargedThisTick = coinsDueThisTick;

        await tx.execute('UPDATE users SET coin_balance = $1 WHERE id = $2', [updatedBalance, payer.id]);
        await tx.execute(
          `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
           VALUES ($1, $2, 'COIN', 'CALL_DEBIT', $3, $4, $5, $6)`,
          [
            crypto.randomUUID(),
            payer.id,
            -coinsChargedThisTick,
            call.id,
            `${call.call_type} call minute charge`,
            now,
          ]
        );

        // Verified female hosts earn INR service reward per billed second (₹4/₹5 Audio, ₹16 Video)
        if (earner) {
          hostPaiseThisTick = Math.max(
            0,
            Math.floor((newBillableSeconds * hostPaisePerMin) / 60) -
              Math.floor((prevBillableSeconds * hostPaisePerMin) / 60)
          );
          if (hostPaiseThisTick > 0) {
            await tx.execute('UPDATE users SET host_earnings_paise = host_earnings_paise + $1 WHERE id = $2', [
              hostPaiseThisTick,
              earner.id,
            ]);
            await tx.execute(
              `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
               VALUES ($1, $2, 'HOST_EARNING', 'HOST_CALL_CREDIT', $3, $4, $5, $6)`,
              [
                crypto.randomUUID(),
                earner.id,
                hostPaiseThisTick,
                call.id,
                `Listener reward for ${call.call_type.toLowerCase()} call`,
                now,
              ]
            );
          }
        }
      }
    }

    const totalCoinsCharged = call.coins_charged + coinsChargedThisTick;
    const totalHostPaise = call.host_earned_paise + hostPaiseThisTick;

    await tx.execute(
      `UPDATE calls SET
        status = $1,
        billing_started_at = COALESCE(billing_started_at, $2),
        ended_at = CASE WHEN $3 = 1 THEN $4 ELSE ended_at END,
        duration_seconds = $5,
        billable_seconds = $6,
        dark_screen_paused_seconds = $7,
        coins_charged = $8,
        host_earned_paise = $9,
        end_reason = COALESCE($10, end_reason)
       WHERE id = $11`,
      [
        shouldTerminate ? 'ENDED' : 'ACTIVE',
        inFreeVibeCheck ? null : now,
        shouldTerminate ? 1 : 0,
        now,
        newDuration,
        paidBillableSecondsEnd,
        newDarkPausedSeconds,
        totalCoinsCharged,
        totalHostPaise,
        terminateReason ?? null,
        call.id,
      ]
    );

    if (shouldTerminate) {
      await tx.execute('UPDATE users SET is_busy = 0 WHERE id IN ($1, $2)', [caller.id, callee.id]);
    }

    const estimatedRemainingSeconds =
      callerPays && ratePerMin > 0 ? Math.floor((updatedBalance * 60) / ratePerMin) : 0;
    const lowBalanceWarning = callerPays && !shouldTerminate && estimatedRemainingSeconds <= 60;

    return {
      callId: call.id,
      durationSeconds: newDuration,
      billableSeconds: paidBillableSecondsEnd,
      inFreeVibeCheck,
      darkScreenPaused: isDarkPaused,
      coinsChargedThisTick,
      totalCoinsCharged,
      callerCoinBalance: updatedBalance,
      hostEarnedPaiseTotal: totalHostPaise,
      estimatedRemainingSeconds,
      lowBalanceWarning,
      shouldTerminate,
      terminateReason,
    };
  });
}

export async function sendVirtualGift(
  params: {
    senderId: string;
    receiverId: string;
    callId?: string;
    giftName: string;
    giftCoins: number;
  },
  database: AppDatabase = db
): Promise<{ senderBalance: number; hostEarnedPaise: number }> {
  const settings = await getPlatformSettings(database);
  const coins = Math.max(1, Math.round(params.giftCoins));
  const now = new Date().toISOString();

  return database.withTransaction(async (tx) => {
    const sender = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [params.senderId]);
    const receiver = await tx.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [params.receiverId]);
    if (!sender || !receiver) throw new Error('User not found');
    if (sender.coin_balance < coins) throw new Error('Insufficient coin balance for this gift');

    const newBalance = Number(sender.coin_balance) - coins;
    await tx.execute('UPDATE users SET coin_balance = $1 WHERE id = $2', [newBalance, sender.id]);
    await tx.execute(
      `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
       VALUES ($1, $2, 'COIN', 'GIFT_DEBIT', $3, $4, $5, $6)`,
      [crypto.randomUUID(), sender.id, -coins, params.callId ?? receiver.id, `Sent gift: ${params.giftName}`, now]
    );

    let hostEarnedPaise = 0;
    if (receiver.gender === 'FEMALE' && receiver.is_verified_host) {
      hostEarnedPaise = Math.round((coins * settings.coinToPaiseRate * settings.hostSharePercent) / 100);
      if (hostEarnedPaise > 0) {
        await tx.execute('UPDATE users SET host_earnings_paise = host_earnings_paise + $1 WHERE id = $2', [
          hostEarnedPaise,
          receiver.id,
        ]);
        await tx.execute(
          `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
           VALUES ($1, $2, 'HOST_EARNING', 'HOST_GIFT_CREDIT', $3, $4, $5, $6)`,
          [crypto.randomUUID(), receiver.id, hostEarnedPaise, params.callId ?? sender.id, `Gift reward: ${params.giftName}`, now]
        );
      }
    }

    return { senderBalance: newBalance, hostEarnedPaise };
  });
}
