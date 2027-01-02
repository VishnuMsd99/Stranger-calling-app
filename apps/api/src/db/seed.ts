import crypto from 'node:crypto';
import { AppDatabase } from './adapter';

export const DEFAULT_SETTINGS: Record<string, string> = {
  audio_coins_per_min: '60', // 1 coin/sec
  video_coins_per_min: '300', // 5 coins/sec
  gender_filter_coins: '5',
  free_vibe_check_seconds: '15',
  trial_bonus_coins: '30',
  host_share_percent: '0',
  audio_host_day_paise_per_min: '400', // ₹4/min (06:00–23:59 IST)
  audio_host_night_paise_per_min: '500', // ₹5/min (00:00–05:59 IST)
  video_host_paise_per_min: '1600', // ₹16/min (24h)
  coin_to_paise_rate: '11', // ₹98 / 900 coins ≈ ₹0.11 per coin
  min_payout_paise: '120000', // ₹1,200
  gst_percent: '18',
  announcement_text: '',
  announcement_active: '0',
};

export async function seedDatabase(
  database: AppDatabase,
  options: { includeDemoUsers?: boolean } = {}
): Promise<void> {
  const includeDemoUsers = options.includeDemoUsers ?? (process.env.NODE_ENV === 'test');
  const now = new Date().toISOString();

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await database.execute(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO NOTHING`,
      [key, value, now]
    );
  }

  // Upgrade legacy initial rates (10/40/120) cleanly to 60 audio coins/min (1c/sec) & 300 video coins/min (5c/sec)
  await database.execute(
    "UPDATE app_settings SET value = '60', updated_at = $1 WHERE key = 'audio_coins_per_min' AND value IN ('10', '120')",
    [now]
  );
  await database.execute(
    "UPDATE app_settings SET value = '300', updated_at = $1 WHERE key = 'video_coins_per_min' AND value IN ('40', '120')",
    [now]
  );
  await database.execute(
    "UPDATE app_settings SET value = '11', updated_at = $1 WHERE key = 'coin_to_paise_rate' AND value = '100'",
    [now]
  );
  await database.execute(
    "UPDATE app_settings SET value = '120000', updated_at = $1 WHERE key = 'min_payout_paise' AND value IN ('50000', '100000')",
    [now]
  );
  await database.execute(
    "UPDATE app_settings SET value = '0', updated_at = $1 WHERE key = 'host_share_percent' AND value = '45'",
    [now]
  );

  if (includeDemoUsers) {
    const existingPackRow = await database.queryOne<{ count: number | string }>(
      'SELECT COUNT(*) as count FROM coin_packs'
    );
    if (Number(existingPackRow?.count ?? 0) === 0) {
      const packs = [
        { id: 'pack-welcome', title: 'Welcome Offer', coins: 150, bonus_coins: 150, price_inr_paise: 1900, original_price_inr_paise: 3900, play_sku: 'stranger_coins_welcome' },
        { id: 'pack-starter', title: 'Starter Pack', coins: 450, bonus_coins: 0, price_inr_paise: 4900, original_price_inr_paise: 6900, play_sku: 'stranger_coins_450' },
        { id: 'pack-popular', title: 'Popular Pack', coins: 900, bonus_coins: 0, price_inr_paise: 9900, original_price_inr_paise: 12900, play_sku: 'stranger_coins_900' },
        { id: 'pack-value', title: 'Super Talker', coins: 2250, bonus_coins: 150, price_inr_paise: 24900, original_price_inr_paise: 29900, play_sku: 'stranger_coins_2400' },
        { id: 'pack-vip', title: 'Royal Club', coins: 4500, bonus_coins: 500, price_inr_paise: 49900, original_price_inr_paise: 59900, play_sku: 'stranger_coins_5000' },
      ];

      for (const pack of packs) {
        await database.execute(
          `INSERT INTO coin_packs (id, title, coins, bonus_coins, price_inr_paise, original_price_inr_paise, play_sku, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 1)
           ON CONFLICT (id) DO NOTHING`,
          [
            pack.id,
            pack.title,
            pack.coins,
            pack.bonus_coins,
            pack.price_inr_paise,
            pack.original_price_inr_paise,
            pack.play_sku,
          ]
        );
      }
    }
  }

  await database.execute(
    `INSERT INTO promo_codes (id, code, bonus_coins, max_uses, used_count, is_active, created_at)
     VALUES ($1, $2, $3, $4, 0, 1, $5)
     ON CONFLICT (code) DO NOTHING`,
    ['promo-welcome50', 'WEBTOOLINER50', 50, 500, now]
  );

  const existingAdmin = await database.queryOne<{ id: string }>('SELECT id FROM users WHERE id = $1', ['user-admin-1']);
  if (!existingAdmin) {
    await database.execute(
      `INSERT INTO users (
        id, phone, public_handle, nickname, gender, role, languages, moods, avatar_id, bio,
        voice_intro_url, is_verified_host, kyc_status, coin_balance, host_earnings_paise,
        trust_score, is_online, is_busy, is_banned, terms_accepted_at, is_18_plus_confirmed, created_at
      ) VALUES (
        'user-admin-1', '+919000000000', 'ADMIN-01', 'Platform Ops', 'FEMALE', 'ADMIN',
        '["ml","en","hi"]', '["Support"]', 'avatar-admin', 'Platform Moderation & Safety Lead',
        NULL, 0, 'APPROVED', 0, 0,
        100, 0, 0, 0, $1, 1, $1
      )`,
      [now]
    );
  }

  if (!includeDemoUsers) {
    return;
  }

  const existingUsers = await database.queryOne<{ count: number | string }>(
    "SELECT COUNT(*) as count FROM users WHERE id != 'user-admin-1'"
  );
  if (Number(existingUsers?.count ?? 0) > 0) {
    return;
  }

  const demoUsers = [
    {
      id: 'user-host-ml-1',
      phone: '+919000000101',
      public_handle: 'KD-2048',
      nickname: 'Nila_M',
      gender: 'FEMALE',
      role: 'HOST',
      languages: JSON.stringify(['ml', 'en']),
      moods: JSON.stringify(['Late Night Talk', 'Movies & Music']),
      avatar_id: 'avatar-lotus',
      bio: 'Kochi girl. Love Malayalam cinema, rain playlists, and meaningful random conversations.',
      voice_intro_url: 'demo-voice-ml',
      is_verified_host: 1,
      kyc_status: 'APPROVED',
      coin_balance: 0,
      host_earnings_paise: 84500,
      is_online: 1,
    },
    {
      id: 'user-host-ta-1',
      phone: '+919000000102',
      public_handle: 'KD-3194',
      nickname: 'Diya_Chennai',
      gender: 'FEMALE',
      role: 'HOST',
      languages: JSON.stringify(['ta', 'ml', 'en']),
      moods: JSON.stringify(['Chill Talk', 'Advice']),
      avatar_id: 'avatar-moon',
      bio: 'Good listener for stressful days, Tamil/Malayalam stories, and career venting.',
      voice_intro_url: 'demo-voice-ta',
      is_verified_host: 1,
      kyc_status: 'APPROVED',
      coin_balance: 0,
      host_earnings_paise: 62000,
      is_online: 1,
    },
    {
      id: 'user-host-hi-1',
      phone: '+919000000103',
      public_handle: 'KD-5581',
      nickname: 'Rhea_Vibes',
      gender: 'FEMALE',
      role: 'HOST',
      languages: JSON.stringify(['hi', 'en']),
      moods: JSON.stringify(['Rapid Trivia', 'Chill Talk']),
      avatar_id: 'avatar-star',
      bio: 'Always up for 2 Truths 1 Lie, travel stories, and chill midnight calls.',
      voice_intro_url: 'demo-voice-hi',
      is_verified_host: 1,
      kyc_status: 'APPROVED',
      coin_balance: 0,
      host_earnings_paise: 51000,
      is_online: 1,
    },
    {
      id: 'user-caller-1',
      phone: '+919000000201',
      public_handle: 'KD-7741',
      nickname: 'Arjun_99',
      gender: 'MALE',
      role: 'CALLER',
      languages: JSON.stringify(['ml', 'ta', 'en']),
      moods: JSON.stringify(['Chill Talk', 'Movies & Music']),
      avatar_id: 'avatar-wave',
      bio: 'Night owl from Trivandrum looking for fun chats.',
      voice_intro_url: null,
      is_verified_host: 0,
      kyc_status: 'NONE',
      coin_balance: 120,
      host_earnings_paise: 0,
      is_online: 1,
    },
  ];

  for (const u of demoUsers) {
    await database.execute(
      `INSERT INTO users (
        id, phone, public_handle, nickname, gender, role, languages, moods, avatar_id, bio,
        voice_intro_url, is_verified_host, kyc_status, coin_balance, host_earnings_paise,
        trust_score, is_online, is_busy, is_banned, terms_accepted_at, is_18_plus_confirmed, created_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15,
        100, $16, 0, 0, $17, 1, $17
      )`,
      [
        u.id, u.phone, u.public_handle, u.nickname, u.gender, u.role, u.languages, u.moods, u.avatar_id, u.bio,
        u.voice_intro_url, u.is_verified_host, u.kyc_status, u.coin_balance, u.host_earnings_paise,
        u.is_online, now,
      ]
    );
  }

  // Seed one pending female KYC verification so Admin Dashboard immediately shows review workflow
  await database.execute(
    `INSERT INTO users (
      id, phone, public_handle, nickname, gender, role, languages, moods, avatar_id, bio,
      is_verified_host, kyc_status, coin_balance, host_earnings_paise,
      trust_score, is_online, is_busy, is_banned, terms_accepted_at, is_18_plus_confirmed, created_at
    ) VALUES (
      'user-host-pending-1', '+919000000109', 'KD-9012', 'Meera_K', 'FEMALE', 'HOST',
      '["ml","en"]', '["Late Night Talk"]', 'avatar-petal', 'Waiting for host verification.',
      0, 'PENDING', 0, 0, 100, 0, 0, 0, $1, 1, $1
    )`,
    [now]
  );

  await database.execute(
    `INSERT INTO host_verifications (
      id, user_id, selfie_media_url, voice_sample_url, pan_number, upi_id, status, created_at
    ) VALUES ($1, 'user-host-pending-1', 'https://example.invalid/kyc/meera-selfie.jpg', 'https://example.invalid/kyc/meera-voice.webm', 'ABCDE1234F', 'meera@okicici', 'PENDING', $2)`,
    [crypto.randomUUID(), now]
  );
}

const DEMO_USER_IDS = [
  'user-host-ml-1',
  'user-host-ta-1',
  'user-host-hi-1',
  'user-caller-1',
  'user-host-pending-1',
];

export const LEGACY_SEEDED_PACK_IDS = [
  'pack-welcome',
  'pack-starter',
  'pack-popular',
  'pack-value',
  'pack-vip',
];

export async function cleanupLegacySeededCoinPacks(database: AppDatabase): Promise<void> {
  for (const packId of LEGACY_SEEDED_PACK_IDS) {
    const ref = await database.queryOne<{ cnt: number | string }>(
      'SELECT COUNT(*) AS cnt FROM payment_orders WHERE pack_id = $1',
      [packId]
    );
    if (Number(ref?.cnt ?? 0) === 0) {
      await database.execute('DELETE FROM coin_packs WHERE id = $1', [packId]);
    } else {
      await database.execute('UPDATE coin_packs SET is_active = 0 WHERE id = $1', [packId]);
    }
  }
}

export async function cleanupSeededDemoAccounts(database: AppDatabase): Promise<void> {
  const now = new Date().toISOString();
  for (const id of DEMO_USER_IDS) {
    await database.execute('DELETE FROM host_verifications WHERE user_id = $1', [id]);
    await database.execute(
      `UPDATE users
       SET is_online = 0,
           is_busy = 0,
           is_verified_host = 0,
           is_banned = 1,
           deleted_at = COALESCE(deleted_at, $1)
       WHERE id = $2`,
      [now, id]
    );
    try {
      await database.execute('DELETE FROM users WHERE id = $1', [id]);
    } catch {
      // Retain soft-deleted row if referenced by historical call/ledger records
    }
  }
}
