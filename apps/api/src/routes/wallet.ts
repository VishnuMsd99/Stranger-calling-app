import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AppDatabase, db } from '../db/adapter';
import { AuthenticatedRequest, requireUser } from '../middleware/auth';
import {
  CoinPackRow,
  confirmCoinOrder,
  createWebCoinOrder,
  recordGooglePlayPurchase,
} from '../services/payments';
import { requestHostPayout } from '../services/payouts';
import { getPlatformSettings } from '../services/settings';

export const walletRouter = Router();

function getIstDateKey(offsetDays = 0): string {
  const istMs = Date.now() + 330 * 60_000 + offsetDays * 86_400_000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function getIstDayStartIso(istDate: string): string {
  return new Date(`${istDate}T00:00:00.000+05:30`).toISOString();
}

const DAILY_STREAK_TARGET_MINS = 240; // 4 hours paid talk time/day
const DAILY_STREAK_BONUS_PAISE = 5000; // ₹50 bonus for 4 hrs (240 paid mins)/day

async function getCheckinState(userId: string) {
  const today = getIstDateKey(0);
  const rows = await db.query<{ checkin_date: string }>(
    'SELECT checkin_date FROM daily_checkins WHERE user_id = $1 ORDER BY checkin_date DESC LIMIT 14',
    [userId]
  );
  const dates = new Set(rows.map((r) => r.checkin_date));
  const checkedInToday = dates.has(today);

  let streakDays = 0;
  let cursorOffset = checkedInToday ? 0 : -1;
  while (dates.has(getIstDateKey(cursorOffset))) {
    streakDays += 1;
    cursorOffset -= 1;
  }
  const nextRewardCoins = Math.min(20, 10 + streakDays * 2);
  return { checkedInToday, streakDays, nextRewardCoins };
}

async function getHostStreakState(userId: string) {
  const today = getIstDateKey(0);
  const startIso = getIstDayStartIso(today);
  const [durRow, claimRow] = await Promise.all([
    db.queryOne<{ total_sec: number | string | null }>(
      `SELECT COALESCE(SUM(billable_seconds), 0) AS total_sec
       FROM calls
       WHERE (callee_id = $1 OR caller_id = $1) AND started_at >= $2`,
      [userId, startIso]
    ),
    db.queryOne<{ id: string }>(
      'SELECT id FROM host_streak_claims WHERE host_id = $1 AND claim_date = $2',
      [userId, today]
    ),
  ]);
  const todaySeconds = Number(durRow?.total_sec ?? 0);
  const todayMinutes = Math.floor(todaySeconds / 60);
  const claimedToday = Boolean(claimRow);
  return {
    todayMinutes,
    targetMinutes: DAILY_STREAK_TARGET_MINS,
    bonusPaise: DAILY_STREAK_BONUS_PAISE,
    claimedToday,
    canClaim: !claimedToday && todayMinutes >= DAILY_STREAK_TARGET_MINS,
  };
}

/**
 * Computes integer-paise daily & rolling-7-day host earnings and talk minutes
 * scoped strictly to the requesting host (`userId`).
 */
export async function getHostEarningsStats(userId: string, database: AppDatabase = db) {
  const todayStartIso = getIstDayStartIso(getIstDateKey(0));
  const weekStartIso = getIstDayStartIso(getIstDateKey(-6));

  const [todayEarnRow, weekEarnRow, todayDurRow, weekDurRow] = await Promise.all([
    database.queryOne<{ total_paise: number | string | null }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_paise
       FROM wallet_transactions
       WHERE user_id = $1 AND ledger_type = 'HOST_EARNING' AND amount > 0 AND created_at >= $2`,
      [userId, todayStartIso]
    ),
    database.queryOne<{ total_paise: number | string | null }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_paise
       FROM wallet_transactions
       WHERE user_id = $1 AND ledger_type = 'HOST_EARNING' AND amount > 0 AND created_at >= $2`,
      [userId, weekStartIso]
    ),
    database.queryOne<{ total_sec: number | string | null }>(
      `SELECT COALESCE(SUM(billable_seconds), 0) AS total_sec
       FROM calls
       WHERE (callee_id = $1 OR caller_id = $1) AND started_at >= $2`,
      [userId, todayStartIso]
    ),
    database.queryOne<{ total_sec: number | string | null }>(
      `SELECT COALESCE(SUM(billable_seconds), 0) AS total_sec
       FROM calls
       WHERE (callee_id = $1 OR caller_id = $1) AND started_at >= $2`,
      [userId, weekStartIso]
    ),
  ]);

  return {
    todayEarningsPaise: Math.round(Number(todayEarnRow?.total_paise ?? 0)),
    weeklyEarningsPaise: Math.round(Number(weekEarnRow?.total_paise ?? 0)),
    todayMinutes: Math.floor(Number(todayDurRow?.total_sec ?? 0) / 60),
    weeklyMinutes: Math.floor(Number(weekDurRow?.total_sec ?? 0) / 60),
  };
}

walletRouter.get('/packs', async (_req, res) => {
  const packs = await db.query<CoinPackRow>('SELECT * FROM coin_packs WHERE is_active = 1 ORDER BY price_inr_paise ASC');
  res.json({
    packs: packs.map((p) => {
      const pricePaise = Number(p.price_inr_paise);
      const originalPaise = Number(p.original_price_inr_paise ?? 0);
      return {
        id: p.id,
        title: p.title,
        coins: Number(p.coins),
        bonusCoins: Number(p.bonus_coins),
        totalCoins: Number(p.coins) + Number(p.bonus_coins),
        priceInrPaise: pricePaise,
        priceInr: pricePaise / 100,
        originalPriceInrPaise: originalPaise,
        originalPriceInr: originalPaise > pricePaise ? originalPaise / 100 : null,
        playSku: p.play_sku,
      };
    }),
  });
});

walletRouter.get('/summary', requireUser, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const settings = await getPlatformSettings();
  const [transactions, payouts, paidOrderRow, dailyCheckin, dailyStreak, hostStats] = await Promise.all([
    db.query('SELECT * FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30', [user.id]),
    db.query('SELECT * FROM payout_requests WHERE host_id = $1 ORDER BY created_at DESC LIMIT 20', [user.id]),
    db.queryOne<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM payment_orders WHERE user_id = $1 AND status = 'PAID'",
      [user.id]
    ),
    getCheckinState(user.id),
    user.gender === 'FEMALE' ? getHostStreakState(user.id) : Promise.resolve(null),
    user.gender === 'FEMALE' ? getHostEarningsStats(user.id) : Promise.resolve(null),
  ]);

  res.json({
    coinBalance: Number(user.coin_balance),
    hostEarningsPaise: Number(user.host_earnings_paise),
    minPayoutPaise: settings.minPayoutPaise,
    isFirstRechargeAvailable: Number(paidOrderRow?.cnt ?? 0) === 0,
    dailyCheckin,
    dailyStreak,
    hostStats,
    transactions,
    payouts,
  });
});

// Daily Check-In Bonus Coins (+10 to +20 coins once per IST day)
walletRouter.post('/checkin', requireUser, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.gender !== 'MALE') {
    res.status(400).json({ error: 'Daily bonus coins are for paid caller accounts' });
    return;
  }

  const today = getIstDateKey(0);
  const now = new Date().toISOString();
  const state = await getCheckinState(user.id);
  if (state.checkedInToday) {
    res.status(409).json({ error: 'Today’s daily check-in reward is already claimed' });
    return;
  }

  const coinsAwarded = state.nextRewardCoins;
  const newBalance = await db.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO daily_checkins (id, user_id, checkin_date, coins_awarded, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), user.id, today, coinsAwarded, now]
    );
    await tx.execute('UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2', [coinsAwarded, user.id]);
    await tx.execute(
      `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
       VALUES ($1, $2, 'COIN', 'DAILY_CHECKIN', $3, $4, $5, $6)`,
      [
        crypto.randomUUID(),
        user.id,
        coinsAwarded,
        today,
        `Daily check-in reward (Day ${state.streakDays + 1})`,
        now,
      ]
    );
    const updated = await tx.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
      user.id,
    ]);
    return Number(updated?.coin_balance ?? 0);
  });

  res.json({ coinsAwarded, coinBalance: newBalance, streakDays: state.streakDays + 1 });
});

// Verified Female Host Daily Streak Bonus (+₹50 after 30 paid mins in a day)
walletRouter.post('/streak/claim', requireUser, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.gender !== 'FEMALE' || !user.is_verified_host) {
    res.status(403).json({ error: 'Daily streak reward is for verified female hosts only' });
    return;
  }

  const streak = await getHostStreakState(user.id);
  if (streak.claimedToday) {
    res.status(409).json({ error: 'Today’s ₹50 streak bonus is already claimed' });
    return;
  }
  if (!streak.canClaim) {
    res.status(400).json({
      error: `Talk ${streak.targetMinutes - streak.todayMinutes} more paid mins today to unlock ₹50 bonus.`,
    });
    return;
  }

  const today = getIstDateKey(0);
  const now = new Date().toISOString();
  const newEarnings = await db.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO host_streak_claims (id, host_id, claim_date, bonus_paise, claimed_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), user.id, today, DAILY_STREAK_BONUS_PAISE, now]
    );
    await tx.execute('UPDATE users SET host_earnings_paise = host_earnings_paise + $1 WHERE id = $2', [
      DAILY_STREAK_BONUS_PAISE,
      user.id,
    ]);
    await tx.execute(
      `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
       VALUES ($1, $2, 'HOST_EARNING', 'STREAK_BONUS', $3, $4, $5, $6)`,
      [
        crypto.randomUUID(),
        user.id,
        DAILY_STREAK_BONUS_PAISE,
        today,
        `Daily 4-hour (${DAILY_STREAK_TARGET_MINS}-min) talk streak bonus`,
        now,
      ]
    );
    const updated = await tx.queryOne<{ host_earnings_paise: number }>(
      'SELECT host_earnings_paise FROM users WHERE id = $1',
      [user.id]
    );
    return Number(updated?.host_earnings_paise ?? 0);
  });

  res.json({ bonusPaise: DAILY_STREAK_BONUS_PAISE, hostEarningsPaise: newEarnings });
});

// Web Coin Store: Create Razorpay (or Dev Test) Order
walletRouter.post('/orders/create', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ packId: z.string().min(1) }).parse(req.body);
    const order = await createWebCoinOrder(req.user!.id, body.packId);
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Order creation failed' });
  }
});

// Web Coin Store: Verify Razorpay signature and credit coins atomically
walletRouter.post('/orders/verify', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        orderId: z.string().min(1),
        providerOrderId: z.string().min(1),
        providerPaymentId: z.string().min(1),
        signature: z.string().optional(),
      })
      .parse(req.body);

    const result = await confirmCoinOrder({
      userId: req.user!.id,
      orderId: body.orderId,
      providerOrderId: body.providerOrderId,
      providerPaymentId: body.providerPaymentId,
      signature: body.signature,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payment verification failed' });
  }
});

// Flutter Play Store App: Verify Google Play Billing / Alternative Billing purchase token
walletRouter.post('/google-play/verify', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        packId: z.string().min(1),
        purchaseToken: z.string().min(6),
        isAlternativeBilling: z.boolean().optional(),
      })
      .parse(req.body);

    const result = await recordGooglePlayPurchase({
      userId: req.user!.id,
      packId: body.packId,
      purchaseToken: body.purchaseToken,
      isAlternativeBilling: body.isAlternativeBilling,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Google Play verification failed' });
  }
});

// Verified Female Host Withdrawal Request (with automated TDS calculation)
walletRouter.post('/payouts/request', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ amountPaise: z.number().int().positive() }).parse(req.body);
    const result = await requestHostPayout({
      hostId: req.user!.id,
      amountPaise: body.amountPaise,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payout request failed' });
  }
});

// Promo / Coupon Code Redemption (Server-owned atomic bonus coin credit)
walletRouter.post('/promo/claim', requireUser, async (req: AuthenticatedRequest, res) => {
  try {
    const body = z.object({ code: z.string().min(3).max(24) }).parse(req.body);
    const user = req.user!;
    if (user.gender !== 'MALE') {
      res.status(400).json({ error: 'Promo bonus coins apply to paid caller accounts' });
      return;
    }

    const cleanCode = body.code.trim().toUpperCase();
    const promo = await db.queryOne<{
      id: string;
      code: string;
      bonus_coins: number;
      max_uses: number;
      used_count: number;
      is_active: number;
    }>('SELECT * FROM promo_codes WHERE UPPER(code) = $1', [cleanCode]);

    if (!promo || !promo.is_active) {
      res.status(404).json({ error: 'Promo code is invalid or expired' });
      return;
    }
    if (Number(promo.used_count) >= Number(promo.max_uses)) {
      res.status(409).json({ error: 'This promo code has reached its redemption limit' });
      return;
    }

    const already = await db.queryOne<{ id: string }>(
      'SELECT id FROM promo_redemptions WHERE promo_id = $1 AND user_id = $2',
      [promo.id, user.id]
    );
    if (already) {
      res.status(409).json({ error: 'You have already redeemed this promo code' });
      return;
    }

    const now = new Date().toISOString();
    const coinsAwarded = Number(promo.bonus_coins);
    const newBalance = await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO promo_redemptions (id, promo_id, user_id, coins_awarded, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [crypto.randomUUID(), promo.id, user.id, coinsAwarded, now]
      );
      await tx.execute('UPDATE promo_codes SET used_count = used_count + 1 WHERE id = $1', [promo.id]);
      await tx.execute('UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2', [coinsAwarded, user.id]);
      await tx.execute(
        `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
         VALUES ($1, $2, 'COIN', 'PROMO_CODE', $3, $4, $5, $6)`,
        [crypto.randomUUID(), user.id, coinsAwarded, promo.id, `Promo code ${promo.code}`, now]
      );
      const updated = await tx.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
        user.id,
      ]);
      return Number(updated?.coin_balance ?? 0);
    });

    res.json({ code: promo.code, coinsAwarded, coinBalance: newBalance });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Promo redemption failed' });
  }
});
