import { AppDatabase, db } from '../db/adapter';
import { DEFAULT_SETTINGS } from '../db/seed';

export interface PlatformSettings {
  audioCoinsPerMin: number;
  videoCoinsPerMin: number;
  genderFilterCoins: number;
  freeVibeCheckSeconds: number;
  trialBonusCoins: number;
  hostSharePercent: number;
  audioHostDayPaisePerMin: number;
  audioHostNightPaisePerMin: number;
  videoHostPaisePerMin: number;
  coinToPaiseRate: number;
  minPayoutPaise: number;
  gstPercent: number;
  announcementText: string;
  announcementActive: boolean;
}

export async function getPlatformSettings(database: AppDatabase = db): Promise<PlatformSettings> {
  const rows = await database.query<{ key: string; value: string }>('SELECT key, value FROM app_settings');
  const map: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    map[row.key] = row.value;
  }

  return {
    audioCoinsPerMin: Number(map.audio_coins_per_min),
    videoCoinsPerMin: Number(map.video_coins_per_min),
    genderFilterCoins: Number(map.gender_filter_coins),
    freeVibeCheckSeconds: Number(map.free_vibe_check_seconds),
    trialBonusCoins: Number(map.trial_bonus_coins),
    hostSharePercent: Number(map.host_share_percent),
    audioHostDayPaisePerMin: Number(map.audio_host_day_paise_per_min),
    audioHostNightPaisePerMin: Number(map.audio_host_night_paise_per_min),
    videoHostPaisePerMin: Number(map.video_host_paise_per_min),
    coinToPaiseRate: Number(map.coin_to_paise_rate),
    minPayoutPaise: Number(map.min_payout_paise),
    gstPercent: Number(map.gst_percent),
    announcementText: map.announcement_text || '',
    announcementActive: map.announcement_active === '1' || map.announcement_active === 'true',
  };
}

export async function updatePlatformSettings(
  updates: Record<string, string>,
  database: AppDatabase = db
): Promise<PlatformSettings> {
  const now = new Date().toISOString();
  for (const [key, value] of Object.entries(updates)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    await database.execute(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      [key, String(value), now]
    );
  }
  return getPlatformSettings(database);
}
