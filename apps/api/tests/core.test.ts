import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { AppDatabase } from '../src/db/adapter';
import { seedDatabase } from '../src/db/seed';
import { sendOtp, verifyOtpAndLogin } from '../src/services/auth';
import { matchmakingQueue } from '../src/services/matchmaking';
import { confirmCoinOrder, createWebCoinOrder, recordGooglePlayPurchase } from '../src/services/payments';
import { calculateHostTdsPaise } from '../src/services/payouts';
import { buildHostLeaderboard } from '../src/routes/discovery';
import { getHostEarningsStats } from '../src/routes/wallet';
import { processCallHeartbeat } from '../src/services/wallet';
import { endCallById, expireStaleRingingCalls } from '../src/socket';
import { toPublicProfile } from '../src/types';

async function setupMemoryDb(): Promise<AppDatabase> {
  const database = new AppDatabase(':memory:');
  await database.init();
  await seedDatabase(database, { includeDemoUsers: true });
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

test('15s Free Vibe Check, Dark-Screen Auto-Pause, 1c/s Audio (₹4 day / ₹5 night IST) & 5c/s Video (₹16 24h)', async () => {
  const database = await setupMemoryDb();
  const now = new Date().toISOString();

  // 1) Daytime Video call (14:00 IST -> 08:30 UTC): 5 coins/sec caller, ₹16/min (1600 paise/min) host
  const videoCallId = crypto.randomUUID();
  const dayTimeMs = Date.UTC(2026, 11, 30, 8, 30, 0); // 14:00 IST
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'VIDEO', 'DIRECT', 'ml', 'room_video_test', 'ACTIVE', $2)`,
    [videoCallId, now]
  );

  // First 15 seconds: Free Vibe Check -> 0 coins charged!
  const tick1 = await processCallHeartbeat(
    { callId: videoCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  assert.equal(tick1.inFreeVibeCheck, true);
  assert.equal(tick1.coinsChargedThisTick, 0);
  assert.equal(tick1.callerCoinBalance, 120);

  // Next 15 seconds with Dark Screen Pause active -> still 0 coins charged!
  const tickDark = await processCallHeartbeat(
    { callId: videoCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: true, nowMs: dayTimeMs },
    database
  );
  assert.equal(tickDark.darkScreenPaused, true);
  assert.equal(tickDark.coinsChargedThisTick, 0);
  assert.equal(tickDark.callerCoinBalance, 120);

  // Next 15 seconds active video -> 15s * 5 coins/sec = 75 coins deducted -> 45 remaining, 15/60 * 1600 = 400 paise!
  const tick2 = await processCallHeartbeat(
    { callId: videoCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  assert.equal(tick2.inFreeVibeCheck, false);
  assert.equal(tick2.coinsChargedThisTick, 75);
  assert.equal(tick2.callerCoinBalance, 45);
  assert.equal(tick2.hostEarnedPaiseTotal, 400);

  // Next 15 seconds -> 75 coins due, 45 available (9s paid) -> partial host earn = 9/60 * 1600 = 240 paise, terminates!
  const tick3 = await processCallHeartbeat(
    { callId: videoCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  assert.equal(tick3.coinsChargedThisTick, 45);
  assert.equal(tick3.callerCoinBalance, 0);
  assert.equal(tick3.hostEarnedPaiseTotal, 640);
  assert.equal(tick3.shouldTerminate, true);
  assert.equal(tick3.terminateReason, 'INSUFFICIENT_COINS');

  // 2) Audio call: 1 coin/sec caller (60 c/m), ₹4/min daytime IST, ₹5/min midnight 12 AM - 6 AM IST
  await database.execute('UPDATE users SET coin_balance = 300 WHERE id = $1', ['user-caller-1']);
  const audioDayCallId = crypto.randomUUID();
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ta-1', 'AUDIO', 'DIRECT', 'ml', 'room_audio_day', 'ACTIVE', $2)`,
    [audioDayCallId, now]
  );
  await processCallHeartbeat(
    { callId: audioDayCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  const audioDayTick = await processCallHeartbeat(
    { callId: audioDayCallId, actorUserId: 'user-caller-1', deltaSeconds: 60, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  assert.equal(audioDayTick.coinsChargedThisTick, 60);
  assert.equal(audioDayTick.hostEarnedPaiseTotal, 400); // ₹4/min

  // Night window (02:00 IST -> 20:30 UTC previous day): Audio = ₹5/min, Video = ₹16/min
  const nightTimeMs = Date.UTC(2026, 11, 29, 20, 30, 0); // 02:00 IST on Dec 30
  const audioNightCallId = crypto.randomUUID();
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-hi-1', 'AUDIO', 'DIRECT', 'ml', 'room_audio_night', 'ACTIVE', $2)`,
    [audioNightCallId, now]
  );
  await processCallHeartbeat(
    { callId: audioNightCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false, nowMs: nightTimeMs },
    database
  );
  const audioNightTick = await processCallHeartbeat(
    { callId: audioNightCallId, actorUserId: 'user-caller-1', deltaSeconds: 60, isDarkScreenPaused: false, nowMs: nightTimeMs },
    database
  );
  assert.equal(audioNightTick.coinsChargedThisTick, 60);
  assert.equal(audioNightTick.hostEarnedPaiseTotal, 500); // ₹5/min during 12 AM - 6 AM IST

  const videoNightCallId = crypto.randomUUID();
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-hi-1', 'VIDEO', 'DIRECT', 'ml', 'room_video_night', 'ACTIVE', $2)`,
    [videoNightCallId, now]
  );
  await processCallHeartbeat(
    { callId: videoNightCallId, actorUserId: 'user-caller-1', deltaSeconds: 15, isDarkScreenPaused: false, nowMs: nightTimeMs },
    database
  );
  const videoNightTick = await processCallHeartbeat(
    { callId: videoNightCallId, actorUserId: 'user-caller-1', deltaSeconds: 30, isDarkScreenPaused: false, nowMs: nightTimeMs },
    database
  );
  assert.equal(videoNightTick.coinsChargedThisTick, 150);
  assert.equal(videoNightTick.hostEarnedPaiseTotal, 800); // 30s * ₹16/min = ₹8 = 800 paise (same at night)

  // Audio -> Video switch must NOT retroactively re-bill earlier Audio seconds at 5x Video rate
  await database.execute('UPDATE users SET coin_balance = 500 WHERE id = $1', ['user-caller-1']);
  const switchCallId = crypto.randomUUID();
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'AUDIO', 'DIRECT', 'ml', 'room_switch_test', 'ACTIVE', $2)`,
    [switchCallId, now]
  );
  // 15s free + 45s paid Audio -> 45 coins, ₹3.00 (300 paise)
  await processCallHeartbeat(
    { callId: switchCallId, actorUserId: 'user-caller-1', deltaSeconds: 60, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  await database.execute("UPDATE calls SET call_type = 'VIDEO' WHERE id = $1", [switchCallId]);
  // 10s paid Video -> ONLY +50 coins (95 total, NOT 275!) and +266 paise (566 total)
  const switchTick = await processCallHeartbeat(
    { callId: switchCallId, actorUserId: 'user-caller-1', deltaSeconds: 10, isDarkScreenPaused: false, nowMs: dayTimeMs },
    database
  );
  assert.equal(switchTick.coinsChargedThisTick, 50);
  assert.equal(switchTick.totalCoinsCharged, 95);
  assert.equal(switchTick.callerCoinBalance, 405);
  assert.equal(switchTick.hostEarnedPaiseTotal, 566);

  await database.close();
});

test('Web Coin Order checkout (₹99 = 900 coins) credits wallet once (idempotent)', async () => {
  const database = await setupMemoryDb();
  const order = await createWebCoinOrder('user-caller-1', 'pack-popular', database);
  assert.equal(order.coinsToCredit, 900);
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
  assert.equal(firstVerify.coinsAdded, 900);
  assert.equal(firstVerify.coinBalance, 1020); // 120 + 900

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
  assert.equal(secondVerify.coinBalance, 1020);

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

test('Host leaderboard (daily & weekly) and host earnings stats respect privacy and IST periods', async () => {
  const database = await setupMemoryDb();
  const now = new Date().toISOString();
  const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();

  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at, ended_at, duration_seconds, billable_seconds, coins_charged, host_earned_paise)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'AUDIO', 'DIRECT', 'ml', 'room_today', 'ENDED', $2, $2, 1800, 1800, 3600, 16200)`,
    [crypto.randomUUID(), now]
  );
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at, ended_at, duration_seconds, billable_seconds, coins_charged, host_earned_paise)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'AUDIO', 'DIRECT', 'ml', 'room_week', 'ENDED', $2, $2, 2400, 2400, 4800, 21600)`,
    [crypto.randomUUID(), threeDaysAgo]
  );
  await database.execute(
    `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
     VALUES ($1, 'user-host-ml-1', 'HOST_EARNING', 'HOST_CALL_CREDIT', 16200, 'room_today', 'Today call', $2)`,
    [crypto.randomUUID(), now]
  );
  await database.execute(
    `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
     VALUES ($1, 'user-host-ml-1', 'HOST_EARNING', 'HOST_CALL_CREDIT', 21600, 'room_week', 'Weekly call', $2)`,
    [crypto.randomUUID(), threeDaysAgo]
  );

  const stats = await getHostEarningsStats('user-host-ml-1', database);
  assert.equal(stats.todayEarningsPaise, 16200);
  assert.equal(stats.weeklyEarningsPaise, 37800);
  assert.equal(stats.todayMinutes, 30);
  assert.equal(stats.weeklyMinutes, 70);

  const dailyBoard = await buildHostLeaderboard(
    { userId: 'user-host-ml-1', userGender: 'FEMALE', period: 'daily' },
    database
  );
  assert.equal(dailyBoard.period, 'daily');
  assert.ok(dailyBoard.leaderboard.length > 0);
  assert.equal(dailyBoard.leaderboard[0].id, 'user-host-ml-1');
  assert.equal(dailyBoard.leaderboard[0].periodMinutes, 30);
  assert.equal(dailyBoard.myRank?.rank, 1);
  assert.equal((dailyBoard.leaderboard[0] as Record<string, unknown>).phone, undefined);
  assert.equal((dailyBoard.leaderboard[0] as Record<string, unknown>).upiId, undefined);

  const weeklyBoard = await buildHostLeaderboard(
    { userId: 'user-host-ml-1', userGender: 'FEMALE', period: 'weekly' },
    database
  );
  assert.equal(weeklyBoard.period, 'weekly');
  assert.equal(weeklyBoard.leaderboard[0].periodMinutes, 70);

  await database.close();
});

test('Host accepts_audio / accepts_video default to 1 and map cleanly into PublicProfile', async () => {
  const database = await setupMemoryDb();
  const hostRow = await database.queryOne<{
    id: string;
    accepts_audio: number;
    accepts_video: number;
  }>('SELECT id, accepts_audio, accepts_video FROM users WHERE id = $1', ['user-host-ml-1']);
  assert.ok(hostRow);
  assert.equal(hostRow.accepts_audio, 1);
  assert.equal(hostRow.accepts_video, 1);

  await database.execute('UPDATE users SET accepts_audio = 0, accepts_video = 1 WHERE id = $1', ['user-host-ml-1']);
  const updated = await database.queryOne<import('../src/types').UserRow>('SELECT * FROM users WHERE id = $1', [
    'user-host-ml-1',
  ]);
  assert.ok(updated);
  const pub = toPublicProfile(updated);
  assert.equal(pub.acceptsAudio, false);
  assert.equal(pub.acceptsVideo, true);

  // OTP send cooldown guard blocks immediate spam resend
  await assert.rejects(() => sendOtp('9876543210', database), /Please wait \d+s before requesting another OTP/);

  await database.close();
});

test('Google Play purchase verification credits once on purchaseState=0 and blocks cancelled/pending/unconfigured', async () => {
  const database = await setupMemoryDb();
  const pack = await database.queryOne<{ id: string; coins: number; bonus_coins: number; play_sku: string }>(
    'SELECT id, coins, bonus_coins, play_sku FROM coin_packs WHERE is_active = 1 LIMIT 1'
  );
  assert.ok(pack);

  const beforeUser = await database.queryOne<{ coin_balance: number }>('SELECT coin_balance FROM users WHERE id = $1', [
    'user-caller-1',
  ]);
  assert.ok(beforeUser);
  const expectedAdded = pack.coins + pack.bonus_coins;

  // Fail closed when requireServerVerification=true without configured service account
  await assert.rejects(
    () =>
      recordGooglePlayPurchase(
        { userId: 'user-caller-1', packId: pack.id, purchaseToken: 'tok-unconfigured-1' },
        database,
        { requireServerVerification: true }
      ),
    /not configured/
  );

  // Pending purchaseState=2 must not credit
  await assert.rejects(
    () =>
      recordGooglePlayPurchase(
        { userId: 'user-caller-1', packId: pack.id, purchaseToken: 'tok-pending-1' },
        database,
        {
          verifyFn: async () => ({ purchaseState: 2 }),
        }
      ),
    /pending/
  );

  // Cancelled purchaseState=1 must not credit
  await assert.rejects(
    () =>
      recordGooglePlayPurchase(
        { userId: 'user-caller-1', packId: pack.id, purchaseToken: 'tok-cancel-1' },
        database,
        {
          verifyFn: async () => ({ purchaseState: 1 }),
        }
      ),
    /cancelled/
  );

  // Purchased purchaseState=0 credits once and stores GPA orderId
  const credited = await recordGooglePlayPurchase(
    { userId: 'user-caller-1', packId: pack.id, purchaseToken: 'tok-valid-gpa-1' },
    database,
    {
      verifyFn: async () => ({ purchaseState: 0, orderId: 'GPA.3312-9988-1122-00001' }),
    }
  );
  assert.equal(credited.coinsAdded, expectedAdded);
  assert.equal(credited.coinBalance, beforeUser.coin_balance + expectedAdded);

  const orderRow = await database.queryOne<{ provider_order_id: string }>(
    "SELECT provider_order_id FROM payment_orders WHERE provider_payment_id = 'tok-valid-gpa-1'"
  );
  assert.equal(orderRow?.provider_order_id, 'GPA.3312-9988-1122-00001');

  // Replay of same purchaseToken is idempotent
  const replay = await recordGooglePlayPurchase(
    { userId: 'user-caller-1', packId: pack.id, purchaseToken: 'tok-valid-gpa-1' },
    database,
    {
      verifyFn: async () => ({ purchaseState: 0, orderId: 'GPA.3312-9988-1122-00001' }),
    }
  );
  assert.equal(replay.coinsAdded, 0);
  assert.equal(replay.coinBalance, beforeUser.coin_balance + expectedAdded);

  await database.close();
});

test('endCallById & expireStaleRingingCalls mark unanswered RINGING calls as MISSED and prevent zombie rings', async () => {
  const database = await setupMemoryDb();
  const callId = crypto.randomUUID();
  const now = new Date().toISOString();
  await database.execute('UPDATE users SET is_busy = 1 WHERE id IN ($1, $2)', ['user-caller-1', 'user-host-ml-1']);
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'AUDIO', 'DIRECT', 'ml', 'room_missed_test', 'RINGING', $2)`,
    [callId, now]
  );

  const firstEnd = await endCallById(callId, 'user-caller-1', 'USER_ENDED', database);
  assert.equal(firstEnd, 'OK');
  // Second idempotent call must preserve MISSED status without failing or turning into ENDED
  const secondEnd = await endCallById(callId, 'user-caller-1', 'USER_ENDED', database);
  assert.equal(secondEnd, 'OK');

  const row = await database.queryOne<{ status: string; end_reason: string; duration_seconds: number }>(
    'SELECT status, end_reason, duration_seconds FROM calls WHERE id = $1',
    [callId]
  );
  assert.equal(row?.status, 'MISSED');
  assert.equal(row?.end_reason, 'MISSED');
  assert.equal(Number(row?.duration_seconds), 0);

  const busyRow = await database.queryOne<{ is_busy: number }>('SELECT is_busy FROM users WHERE id = $1', ['user-host-ml-1']);
  assert.equal(Number(busyRow?.is_busy), 0);

  // Stale RINGING call (>55s old) is automatically retired while a fresh RINGING call remains active
  const staleCallId = crypto.randomUUID();
  const freshCallId = crypto.randomUUID();
  const staleIso = new Date(Date.now() - 90_000).toISOString();
  const freshIso = new Date(Date.now() - 5_000).toISOString();
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'AUDIO', 'DIRECT', 'ml', 'room_stale', 'RINGING', $2)`,
    [staleCallId, staleIso]
  );
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at)
     VALUES ($1, 'user-caller-1', 'user-host-ta-1', 'AUDIO', 'DIRECT', 'ta', 'room_fresh', 'RINGING', $2)`,
    [freshCallId, freshIso]
  );

  const expiredCount = await expireStaleRingingCalls(55_000, database);
  assert.equal(expiredCount, 1);

  const staleAfter = await database.queryOne<{ status: string }>('SELECT status FROM calls WHERE id = $1', [staleCallId]);
  const freshAfter = await database.queryOne<{ status: string }>('SELECT status FROM calls WHERE id = $1', [freshCallId]);
  assert.equal(staleAfter?.status, 'MISSED');
  assert.equal(freshAfter?.status, 'RINGING');

  await database.close();
});

test('endCallById settles remaining unbilled seconds up to wall-clock duration cleanly', async () => {
  const database = await setupMemoryDb();
  const callId = crypto.randomUUID();
  const startedAtIso = new Date(Date.now() - 75_000).toISOString(); // 1:15 active call (15s free + 60s paid)

  await database.execute('UPDATE users SET coin_balance = 300, host_earnings_paise = 0 WHERE id IN ($1, $2)', [
    'user-caller-1',
    'user-host-ml-1',
  ]);
  await database.execute(
    `INSERT INTO calls (id, caller_id, callee_id, call_type, match_mode, language, room_name, status, started_at, duration_seconds, billable_seconds, coins_charged, host_earned_paise)
     VALUES ($1, 'user-caller-1', 'user-host-ml-1', 'AUDIO', 'DIRECT', 'ml', 'room_settle_end', 'ACTIVE', $2, 64, 49, 49, 326)`,
    [callId, startedAtIso]
  );
  // Pre-deduct the 49 coins / 326 paise already billed up to 64s
  await database.execute('UPDATE users SET coin_balance = 251 WHERE id = $1', ['user-caller-1']);
  await database.execute('UPDATE users SET host_earnings_paise = 326 WHERE id = $1', ['user-host-ml-1']);

  const settled = await endCallById(callId, 'user-caller-1', 'USER_ENDED', database);
  assert.equal(settled.status, 'OK');
  assert.ok(settled.durationSeconds >= 75);
  assert.equal(settled.coinsCharged, settled.durationSeconds - 15);
  assert.equal(settled.callerCoinBalance, 300 - settled.coinsCharged);
  // Must be at least ₹4.00 (400 paise) for >= 60s paid audio, never stuck at ₹3.26!
  assert.ok(settled.hostEarnedPaiseTotal >= 400);
  assert.equal(settled.hostEarningsPaise, settled.hostEarnedPaiseTotal);

  await database.close();
});
