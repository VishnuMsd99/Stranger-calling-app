import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { AppDatabase } from '../src/db/adapter';
import { seedDatabase } from '../src/db/seed';
import { sendOtp, verifyOtpAndLogin } from '../src/services/auth';
import { matchmakingQueue } from '../src/services/matchmaking';
import { confirmCoinOrder, createWebCoinOrder } from '../src/services/payments';
import { calculateHostTdsPaise } from '../src/services/payouts';
import { processCallHeartbeat } from '../src/services/wallet';
import { toPublicProfile } from '../src/types';

async function setupMemoryDb(): Promise<AppDatabase> {
  const database = new AppDatabase(':memory:');
  await database.init();
  await seedDatabase(database);
  return database;
}

test('OTP login creates masked handle without exposing phone in PublicProfile', async () => {
  const database = await setupMemoryDb();
  const sent = await sendOtp('9876543210', database);
  assert.equal(sent.phone, '+919876543210');
  assert.ok(sent.devOtp);

  const { user, isNewUser } = await verifyOtpAndLogin(
    {
      phone: '9876543210',
      code: sent.devOtp!,
      nickname: 'Kiran_ML',
      gender: 'MALE',
      languages: ['ml', 'en'],
      acceptTerms: true,
      confirm18Plus: true,
    },
    database
  );

  assert.equal(isNewUser, true);
  assert.equal(user.coin_balance, 30); // Welcome trial coins
  const pub = toPublicProfile(user) as unknown as Record<string, unknown>;
  assert.equal(pub.phone, undefined);
  assert.ok(String(pub.publicHandle).startsWith('KD-'));

  await database.close();
});

test('15s Free Vibe Check, Dark-Screen Auto-Pause, and Atomic Coin Billing', async () => {
  const database = await setupMemoryDb();
  const callId = crypto.randomUUID();
  const now = new Date().toISOString();

  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'VIDEO', 'DIRECT', 'ml', 'room_test', 'ACTIVE', $2)`,
    [callId, now]
  );

  // First 15 seconds: Free Vibe Check -> 0 coins charged!
  const tick1 = await processCallHeartbeat(
    { callId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false },
    database
  );
  assert.equal(tick1.inFreeVibeCheck, true);
  assert.equal(tick1.coinsChargedThisTick, 0);
  assert.equal(tick1.callerCoinBalance, 120);

  // Next 15 seconds with Dark Screen Pause active -> still 0 coins charged!
  const tickDark = await processCallHeartbeat(
    { callId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: true },
    database
  );
  assert.equal(tickDark.darkScreenPaused, true);
  assert.equal(tickDark.coinsChargedThisTick, 0);
  assert.equal(tickDark.callerCoinBalance, 120);

  // Next 15 seconds active video -> crosses 15s grace -> bills 1 video min (40 coins) + credits host!
  const tick2 = await processCallHeartbeat(
    { callId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false },
    database
  );
  assert.equal(tick2.inFreeVibeCheck, false);
  assert.equal(tick2.coinsChargedThisTick, 40);
  assert.equal(tick2.callerCoinBalance, 80);
  assert.equal(tick2.hostEarnedPaiseTotal, 1800); // 40 coins * 100 paise * 45% = 1800 paise (₹18)

  // Fast-forward another 120s (2 mins = 80 coins) -> leaves 0 coins
  const tick3 = await processCallHeartbeat(
    { callId, actorUserId: 'user-caller-1', deltaSeconds: 60, isDarkScreenPaused: false },
    database
  );
  assert.equal(tick3.coinsChargedThisTick, 40);
  assert.equal(tick3.callerCoinBalance, 40);

  const tick4 = await processCallHeartbeat(
    { callId, actorUserId: 'user-caller-1', deltaSeconds: 60, isDarkScreenPaused: false },
    database
  );
  assert.equal(tick4.coinsChargedThisTick, 40);
  assert.equal(tick4.callerCoinBalance, 0);

  // Next minute -> insufficient coins -> terminates call!
  const tick5 = await processCallHeartbeat(
    { callId, actorUserId: 'user-caller-1', deltaSeconds: 60, isDarkScreenPaused: false },
    database
  );
  assert.equal(tick5.shouldTerminate, true);
  assert.equal(tick5.terminateReason, 'INSUFFICIENT_COINS');

  await database.close();
});

test('Web Coin Order checkout credits wallet once (idempotent)', async () => {
  const database = await setupMemoryDb();
  const order = await createWebCoinOrder('user-caller-1', 'pack-popular', database);
  assert.equal(order.coinsToCredit, 150); // 120 + 30 bonus
  assert.equal(order.amountPaise, 9900);

  const firstVerify = await confirmCoinOrder(
    {
      userId: 'user-caller-1',
      orderId: order.orderId,
      providerOrderId: order.providerOrderId,
      providerPaymentId: 'pay_dev_123',
    },
    database
  );
  assert.equal(firstVerify.coinsAdded, 150);
  assert.equal(firstVerify.coinBalance, 270); // 120 + 150

  // Repeat verification must not double-credit!
  const secondVerify = await confirmCoinOrder(
    {
      userId: 'user-caller-1',
      orderId: order.orderId,
      providerOrderId: order.providerOrderId,
      providerPaymentId: 'pay_dev_123',
    },
    database
  );
  assert.equal(secondVerify.alreadyPaid, true);
  assert.equal(secondVerify.coinBalance, 270);

  await database.close();
});

test('Host TDS rules apply 0%, 10% (194J), and 20% (206AA no PAN)', () => {
  const belowThreshold = calculateHostTdsPaise({
    grossPaise: 100_000, // ₹1,000
    cumulativeFyGrossPaise: 500_000, // ₹5,000
    hasPan: true,
  });
  assert.equal(belowThreshold.ratePercent, 0);
  assert.equal(belowThreshold.netPaise, 100_000);

  const aboveThreshold = calculateHostTdsPaise({
    grossPaise: 200_000, // ₹2,000
    cumulativeFyGrossPaise: 2_950_000, // ₹29,500 -> crosses ₹30,000
    hasPan: true,
  });
  assert.equal(aboveThreshold.ratePercent, 10);
  assert.equal(aboveThreshold.tdsPaise, 20_000);
  assert.equal(aboveThreshold.netPaise, 180_000);

  const noPan = calculateHostTdsPaise({
    grossPaise: 100_000,
    cumulativeFyGrossPaise: 0,
    hasPan: false,
  });
  assert.equal(noPan.ratePercent, 20);
  assert.equal(noPan.tdsPaise, 20_000);
  assert.equal(noPan.netPaise, 80_000);
});

test('Multi-language matchmaking matches same language and respects block list', () => {
  matchmakingQueue.join({
    userId: 'f1',
    gender: 'FEMALE',
    language: 'ml',
    mood: 'Chill Talk',
    callType: 'AUDIO',
    preferredGender: 'ANY',
    joinedAt: Date.now(),
  });
  matchmakingQueue.join({
    userId: 'f2',
    gender: 'FEMALE',
    language: 'ta',
    mood: 'Chill Talk',
    callType: 'AUDIO',
    preferredGender: 'ANY',
    joinedAt: Date.now(),
  });

  const matched = matchmakingQueue.findMatch(
    {
      userId: 'm1',
      gender: 'MALE',
      language: 'ml',
      mood: 'Chill Talk',
      callType: 'AUDIO',
      preferredGender: 'FEMALE',
      joinedAt: Date.now(),
    },
    new Set()
  );
  assert.equal(matched?.userId, 'f1');

  const blockedSkipped = matchmakingQueue.findMatch(
    {
      userId: 'm1',
      gender: 'MALE',
      language: 'ml',
      mood: 'Chill Talk',
      callType: 'AUDIO',
      preferredGender: 'FEMALE',
      joinedAt: Date.now(),
    },
    new Set(['f1'])
  );
  assert.equal(blockedSkipped, null);

  matchmakingQueue.leave('f1');
  matchmakingQueue.leave('f2');
});
