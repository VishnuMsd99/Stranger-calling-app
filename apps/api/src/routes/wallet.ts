import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/adapter';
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

walletRouter.get('/packs', async (_req, res) => {
  const packs = await db.query<CoinPackRow>('SELECT * FROM coin_packs WHERE is_active = 1 ORDER BY price_inr_paise ASC');
  res.json({
    packs: packs.map((p) => ({
      id: p.id,
      title: p.title,
      coins: Number(p.coins),
      bonusCoins: Number(p.bonus_coins),
      totalCoins: Number(p.coins) + Number(p.bonus_coins),
      priceInrPaise: Number(p.price_inr_paise),
      priceInr: Number(p.price_inr_paise) / 100,
      playSku: p.play_sku,
    })),
  });
});

walletRouter.get('/summary', requireUser, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const settings = await getPlatformSettings();
  const transactions = await db.query(
    'SELECT * FROM wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30',
    [user.id]
  );
  const payouts = await db.query(
    'SELECT * FROM payout_requests WHERE host_id = $1 ORDER BY created_at DESC LIMIT 20',
    [user.id]
  );

  res.json({
    coinBalance: Number(user.coin_balance),
    hostEarningsPaise: Number(user.host_earnings_paise),
    minPayoutPaise: settings.minPayoutPaise,
    transactions,
    payouts,
  });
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
