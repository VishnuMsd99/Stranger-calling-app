import crypto from 'node:crypto';
import { config } from '../config';
import { AppDatabase, db } from '../db/adapter';
import { getGoogleAccessToken, parseServiceAccountConfig } from './googleServiceAccount';
import { getPlatformSettings } from './settings';

export interface CoinPackRow {
  id: string;
  title: string;
  coins: number;
  bonus_coins: number;
  price_inr_paise: number;
  original_price_inr_paise?: number;
  play_sku: string;
  is_active: number;
}

export interface PaymentOrderRow {
  id: string;
  user_id: string;
  pack_id: string;
  provider: 'RAZORPAY' | 'GOOGLE_PLAY' | 'DEV_TEST';
  provider_order_id: string;
  provider_payment_id: string | null;
  amount_inr_paise: number;
  gst_inr_paise: number;
  coins_credited: number;
  status: 'CREATED' | 'PAID' | 'FAILED';
  reported_to_google_at: string | null;
  created_at: string;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(config.razorpayKeyId && config.razorpayKeySecret);
}

export function verifyRazorpayPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
  if (!config.razorpayKeySecret) return false;
  const expected = crypto
    .createHmac('sha256', config.razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export async function createWebCoinOrder(
  userId: string,
  packId: string,
  database: AppDatabase = db
): Promise<{
  orderId: string;
  provider: 'RAZORPAY' | 'DEV_TEST';
  providerOrderId: string;
  amountPaise: number;
  gstPaise: number;
  currency: 'INR';
  razorpayKeyId: string | null;
  coinsToCredit: number;
}> {
  const pack = await database.queryOne<CoinPackRow>('SELECT * FROM coin_packs WHERE id = $1 AND is_active = 1', [
    packId,
  ]);
  if (!pack) throw new Error('Coin pack not found or inactive');

  if (pack.id === 'pack-welcome') {
    const paidRow = await database.queryOne<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM payment_orders WHERE user_id = $1 AND status = 'PAID'",
      [userId]
    );
    if (Number(paidRow?.cnt ?? 0) > 0) {
      throw new Error('Welcome Offer is only available on your first recharge');
    }
  }

  const settings = await getPlatformSettings(database);
  // Extract GST component (18% inclusive in pack MRP)
  const gstPaise = Math.round((pack.price_inr_paise * settings.gstPercent) / (100 + settings.gstPercent));
  const coinsToCredit = pack.coins + pack.bonus_coins;
  const orderId = crypto.randomUUID();
  const now = new Date().toISOString();

  let provider: 'RAZORPAY' | 'DEV_TEST' = 'DEV_TEST';
  let providerOrderId = `order_dev_${crypto.randomBytes(6).toString('hex')}`;

  if (isRazorpayConfigured()) {
    const auth = Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: pack.price_inr_paise,
        currency: 'INR',
        receipt: orderId,
        notes: { userId, packId: pack.id, coins: String(coinsToCredit) },
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Razorpay order creation failed: ${errText}`);
    }
    const rzpOrder = (await resp.json()) as { id: string };
    provider = 'RAZORPAY';
    providerOrderId = rzpOrder.id;
  }

  await database.execute(
    `INSERT INTO payment_orders (
      id, user_id, pack_id, provider, provider_order_id, amount_inr_paise, gst_inr_paise, coins_credited, status, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CREATED', $9)`,
    [orderId, userId, pack.id, provider, providerOrderId, pack.price_inr_paise, gstPaise, coinsToCredit, now]
  );

  return {
    orderId,
    provider,
    providerOrderId,
    amountPaise: pack.price_inr_paise,
    gstPaise,
    currency: 'INR',
    razorpayKeyId: isRazorpayConfigured() ? config.razorpayKeyId : null,
    coinsToCredit,
  };
}

export async function confirmCoinOrder(
  params: {
    userId: string;
    orderId: string;
    providerOrderId: string;
    providerPaymentId: string;
    signature?: string;
  },
  database: AppDatabase = db
): Promise<{ coinBalance: number; coinsAdded: number; alreadyPaid: boolean }> {
  const now = new Date().toISOString();

  return database.withTransaction(async (tx) => {
    const order = await tx.queryOne<PaymentOrderRow>('SELECT * FROM payment_orders WHERE id = $1', [params.orderId]);
    if (!order || order.user_id !== params.userId) {
      throw new Error('Payment order not found');
    }
    if (order.status === 'PAID') {
      const user = await tx.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
        params.userId,
      ]);
      return { coinBalance: Number(user?.coin_balance ?? 0), coinsAdded: 0, alreadyPaid: true };
    }

    if (order.provider === 'RAZORPAY') {
      if (!params.signature || !verifyRazorpayPaymentSignature(order.provider_order_id, params.providerPaymentId, params.signature)) {
        throw new Error('Invalid Razorpay payment signature');
      }
    }

    await tx.execute(
      `UPDATE payment_orders SET status = 'PAID', provider_payment_id = $1 WHERE id = $2`,
      [params.providerPaymentId, order.id]
    );

    await tx.execute('UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2', [
      order.coins_credited,
      params.userId,
    ]);

    await tx.execute(
      `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
       VALUES ($1, $2, 'COIN', 'PURCHASE', $3, $4, $5, $6)`,
      [
        crypto.randomUUID(),
        params.userId,
        order.coins_credited,
        order.id,
        `Coin recharge via ${order.provider}`,
        now,
      ]
    );

    const updated = await tx.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
      params.userId,
    ]);
    return { coinBalance: Number(updated?.coin_balance ?? 0), coinsAdded: order.coins_credited, alreadyPaid: false };
  });
}

export interface GooglePlayVerificationResult {
  orderId?: string;
  purchaseState: number; // 0 = Purchased, 1 = Canceled, 2 = Pending
}

export type VerifyGooglePlayProductFn = (
  packageName: string,
  productId: string,
  purchaseToken: string
) => Promise<GooglePlayVerificationResult>;

export function isGooglePlayVerificationConfigured(): boolean {
  return Boolean(
    parseServiceAccountConfig(config.googlePlayServiceAccountJson, config.googlePlayServiceAccountPath)
  );
}

export async function verifyGooglePlayProductPurchase(
  packageName: string,
  productId: string,
  purchaseToken: string
): Promise<GooglePlayVerificationResult> {
  const sa = parseServiceAccountConfig(config.googlePlayServiceAccountJson, config.googlePlayServiceAccountPath);
  if (!sa) {
    throw new Error('Google Play billing verification is not configured on server');
  }

  const accessToken = await getGoogleAccessToken(
    sa,
    'https://www.googleapis.com/auth/androidpublisher',
    `play:${packageName}`
  );
  if (!accessToken) {
    throw new Error('Failed to authenticate with Google Play Developer API');
  }

  const url =
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}` +
    `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Google Play purchase could not be verified');
  }

  const data = (await res.json()) as { purchaseState?: number; orderId?: string };
  return {
    orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
    purchaseState: typeof data.purchaseState === 'number' ? data.purchaseState : -1,
  };
}

/**
 * Records a verified Google Play Billing (or India Alternative Billing) purchase from the Flutter Android app.
 * Uses Google Play Developer API `purchases.products.get` when configured (and fails closed in live production).
 */
export async function recordGooglePlayPurchase(
  params: {
    userId: string;
    packId: string;
    purchaseToken: string;
    isAlternativeBilling?: boolean;
  },
  database: AppDatabase = db,
  options?: {
    verifyFn?: VerifyGooglePlayProductFn;
    requireServerVerification?: boolean;
  }
): Promise<{ coinBalance: number; coinsAdded: number }> {
  const pack = await database.queryOne<CoinPackRow>('SELECT * FROM coin_packs WHERE id = $1 AND is_active = 1', [
    params.packId,
  ]);
  if (!pack) throw new Error('Coin pack not found');

  if (pack.id === 'pack-welcome') {
    const paidRow = await database.queryOne<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM payment_orders WHERE user_id = $1 AND status = 'PAID'",
      [params.userId]
    );
    if (Number(paidRow?.cnt ?? 0) > 0) {
      throw new Error('Welcome Offer is only available on your first recharge');
    }
  }

  const existingDuplicate = await database.queryOne<{ id: string }>(
    "SELECT id FROM payment_orders WHERE provider = 'GOOGLE_PLAY' AND provider_payment_id = $1",
    [params.purchaseToken]
  );
  if (existingDuplicate) {
    const user = await database.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
      params.userId,
    ]);
    return { coinBalance: Number(user?.coin_balance ?? 0), coinsAdded: 0 };
  }

  let verifiedOrderId = pack.play_sku;
  const hasServiceAccount = isGooglePlayVerificationConfigured();
  const requireStrict =
    options?.requireServerVerification ?? (process.env.GOOGLE_PLAY_REQUIRE_SERVER_VERIFY === 'true');

  if (options?.verifyFn || hasServiceAccount || requireStrict) {
    const verifier = options?.verifyFn ?? verifyGooglePlayProductPurchase;
    const verification = await verifier(config.googlePlayPackageName, pack.play_sku, params.purchaseToken);
    if (verification.purchaseState === 2) {
      throw new Error('Google Play purchase is still pending');
    }
    if (verification.purchaseState !== 0) {
      throw new Error('Google Play purchase was cancelled or invalid');
    }
    if (verification.orderId && verification.orderId.trim()) {
      verifiedOrderId = verification.orderId.trim();
    }
  }

  const settings = await getPlatformSettings(database);
  const gstPaise = Math.round((pack.price_inr_paise * settings.gstPercent) / (100 + settings.gstPercent));
  const coinsToCredit = pack.coins + pack.bonus_coins;
  const now = new Date().toISOString();

  return database.withTransaction(async (tx) => {
    const duplicate = await tx.queryOne<{ id: string }>(
      "SELECT id FROM payment_orders WHERE provider = 'GOOGLE_PLAY' AND provider_payment_id = $1",
      [params.purchaseToken]
    );
    if (duplicate) {
      const user = await tx.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
        params.userId,
      ]);
      return { coinBalance: Number(user?.coin_balance ?? 0), coinsAdded: 0 };
    }

    const orderId = crypto.randomUUID();
    await tx.execute(
      `INSERT INTO payment_orders (
        id, user_id, pack_id, provider, provider_order_id, provider_payment_id,
        amount_inr_paise, gst_inr_paise, coins_credited, status, reported_to_google_at, created_at
      ) VALUES ($1, $2, $3, 'GOOGLE_PLAY', $4, $5, $6, $7, $8, 'PAID', $9, $10)`,
      [
        orderId,
        params.userId,
        pack.id,
        verifiedOrderId,
        params.purchaseToken,
        pack.price_inr_paise,
        gstPaise,
        coinsToCredit,
        params.isAlternativeBilling ? now : null,
        now,
      ]
    );

    await tx.execute('UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2', [coinsToCredit, params.userId]);
    await tx.execute(
      `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
       VALUES ($1, $2, 'COIN', 'PURCHASE', $3, $4, 'Coin purchase via Google Play Billing', $5)`,
      [crypto.randomUUID(), params.userId, coinsToCredit, orderId, now]
    );

    const updated = await tx.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
      params.userId,
    ]);
    return { coinBalance: Number(updated?.coin_balance ?? 0), coinsAdded: coinsToCredit };
  });
}
