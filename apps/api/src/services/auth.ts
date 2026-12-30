import crypto from 'node:crypto';
import { config } from '../config';
import { AppDatabase, db } from '../db/adapter';
import { signOnboardingToken, verifyOnboardingToken } from '../middleware/auth';
import { Gender, UserRow } from '../types';
import { getPlatformSettings } from './settings';

const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_SENDS_PER_WINDOW = 3; // 1 initial + 2 resends per 15 mins
const otpSendTracker = new Map<string, number[]>();

function hashOtp(phone: string, code: string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(`${phone}:${code}`).digest('hex');
}

export function normalizePhone(rawPhone: string): string {
  if (rawPhone.startsWith('google:')) return rawPhone;
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

export async function sendOtp(
  rawPhone: string,
  database: AppDatabase = db
): Promise<{ phone: string; devOtp?: string; provider: string; resendsRemaining: number }> {
  const phone = normalizePhone(rawPhone);
  const nowMs = Date.now();
  const recent = (otpSendTracker.get(phone) ?? []).filter((ts) => nowMs - ts < OTP_RATE_WINDOW_MS);

  if (recent.length > 0) {
    const sinceLast = nowMs - recent[recent.length - 1];
    if (sinceLast < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - sinceLast) / 1000);
      throw new Error(`Please wait ${waitSec}s before requesting another OTP.`);
    }
  }
  if (recent.length >= OTP_MAX_SENDS_PER_WINDOW) {
    const waitMin = Math.max(1, Math.ceil((recent[0] + OTP_RATE_WINDOW_MS - nowMs) / 60000));
    throw new Error(`Too many OTP requests. Please try again in ${waitMin} minute${waitMin === 1 ? '' : 's'}.`);
  }

  const code = config.otpProvider === 'dev' ? '123456' : String(crypto.randomInt(100000, 999999));
  const codeHash = hashOtp(phone, code);
  const now = new Date(nowMs);
  const expiresAt = new Date(nowMs + 5 * 60 * 1000).toISOString();

  await database.execute(
    `INSERT INTO otp_codes (phone, code_hash, expires_at, attempts, created_at)
     VALUES ($1, $2, $3, 0, $4)
     ON CONFLICT (phone) DO UPDATE SET
       code_hash = EXCLUDED.code_hash,
       expires_at = EXCLUDED.expires_at,
       attempts = 0,
       created_at = EXCLUDED.created_at`,
    [phone, codeHash, expiresAt, now.toISOString()]
  );

  if (config.otpProvider === 'fast2sms' && config.fast2smsApiKey) {
    await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: config.fast2smsApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'dlt',
        variables_values: code,
        numbers: phone.replace('+91', ''),
      }),
    });
  } else if (config.otpProvider === 'msg91' && config.msg91AuthKey && config.msg91TemplateId) {
    await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: config.msg91AuthKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: config.msg91TemplateId,
        mobile: phone.replace('+', ''),
        otp: code,
      }),
    });
  } else if (config.otpProvider === 'smsalert' && config.smsalertApiKey && config.smsalertSenderId) {
    const text = config.smsalertOtpTemplate.replace(/\{otp\}|\[otp\]/gi, code);
    const params = new URLSearchParams({
      apikey: config.smsalertApiKey,
      sender: config.smsalertSenderId,
      mobileno: phone.replace('+', ''),
      text,
    });
    if (config.smsalertTemplateId) {
      params.set('templateid', config.smsalertTemplateId);
    }
    const smsRes = await fetch(`https://www.smsalert.co.in/api/push.json?${params.toString()}`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
    const rawBody = await smsRes.text().catch(() => '');
    let smsData: { status?: string; description?: { desc?: string } | string; message?: string } = {};
    try {
      smsData = JSON.parse(rawBody);
    } catch {
      // Non-JSON response
    }
    if (!smsRes.ok || smsData.status === 'error') {
      const desc =
        typeof smsData.description === 'string'
          ? smsData.description
          : smsData.description?.desc || smsData.message || `HTTP ${smsRes.status}: ${rawBody.slice(0, 120) || 'SMS Alert request failed'}`;
      throw new Error(`OTP delivery failed: ${desc}`);
    }
  }

  recent.push(nowMs);
  otpSendTracker.set(phone, recent);

  return {
    phone,
    provider: config.otpProvider,
    resendsRemaining: Math.max(0, OTP_MAX_SENDS_PER_WINDOW - recent.length),
    ...(config.otpProvider === 'dev' ? { devOtp: code } : {}),
  };
}

export async function verifyOtpAndLogin(
  params: {
    phone: string;
    code: string;
    nickname?: string;
    gender?: Gender;
    languages?: string[];
    acceptTerms?: boolean;
    confirm18Plus?: boolean;
  },
  database: AppDatabase = db
): Promise<{ user?: UserRow; isNewUser: boolean; requiresProfileSetup?: boolean; registrationToken?: string }> {
  const phone = normalizePhone(params.phone);
  const otpRow = await database.queryOne<{ phone: string; code_hash: string; expires_at: string; attempts: number }>(
    'SELECT * FROM otp_codes WHERE phone = $1',
    [phone]
  );

  if (!otpRow) {
    throw new Error('OTP not requested for this phone number');
  }
  if (otpRow.attempts >= 5) {
    throw new Error('Too many wrong OTP attempts. Please request a new OTP.');
  }
  if (new Date(otpRow.expires_at).getTime() < Date.now()) {
    throw new Error('OTP has expired. Please request a new OTP.');
  }

  const expectedHash = hashOtp(phone, params.code.trim());
  if (expectedHash !== otpRow.code_hash) {
    await database.execute('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = $1', [phone]);
    throw new Error('Invalid OTP code');
  }

  await database.execute('DELETE FROM otp_codes WHERE phone = $1', [phone]);

  const existing = await database.queryOne<UserRow>('SELECT * FROM users WHERE phone = $1', [phone]);
  if (!existing && (!params.gender || !params.acceptTerms || !params.confirm18Plus)) {
    return {
      isNewUser: true,
      requiresProfileSetup: true,
      registrationToken: signOnboardingToken(phone),
    };
  }

  return loginOrCreateVerifiedPhoneUser(
    {
      phone,
      nickname: params.nickname,
      gender: params.gender,
      languages: params.languages,
      acceptTerms: params.acceptTerms,
      confirm18Plus: params.confirm18Plus,
    },
    database
  );
}

export async function completeOtpRegistration(
  params: {
    registrationToken: string;
    nickname?: string;
    gender: Gender;
    languages?: string[];
    acceptTerms: boolean;
    confirm18Plus: boolean;
  },
  database: AppDatabase = db
): Promise<{ user: UserRow; isNewUser: boolean }> {
  const phone = verifyOnboardingToken(params.registrationToken);
  return loginOrCreateVerifiedPhoneUser(
    {
      phone,
      nickname: params.nickname,
      gender: params.gender,
      languages: params.languages,
      acceptTerms: params.acceptTerms,
      confirm18Plus: params.confirm18Plus,
    },
    database
  );
}

export async function loginWithGoogleIdToken(
  params: {
    idToken?: string;
    accessToken?: string;
    nickname?: string;
    gender?: Gender;
    languages?: string[];
    acceptTerms?: boolean;
    confirm18Plus?: boolean;
  },
  database: AppDatabase = db
): Promise<{ user?: UserRow; isNewUser: boolean; requiresProfileSetup?: boolean; registrationToken?: string }> {
  let sub: string | undefined;
  let aud: string | undefined;
  let emailVerified: string | boolean | undefined;
  let givenName: string | undefined;
  let fullName: string | undefined;

  if (params.idToken && params.idToken.trim()) {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(params.idToken.trim())}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!verifyRes.ok) {
      throw new Error('Google sign-in token verification failed');
    }
    const info = (await verifyRes.json()) as {
      sub?: string;
      aud?: string;
      email_verified?: string | boolean;
      given_name?: string;
      name?: string;
    };
    sub = info.sub;
    aud = info.aud;
    emailVerified = info.email_verified;
    givenName = info.given_name;
    fullName = info.name;
  } else if (params.accessToken && params.accessToken.trim()) {
    const tokenRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(params.accessToken.trim())}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!tokenRes.ok) {
      throw new Error('Google access token verification failed');
    }
    const tInfo = (await tokenRes.json()) as {
      sub?: string;
      aud?: string;
      azp?: string;
      email_verified?: string | boolean;
    };
    sub = tInfo.sub;
    aud = tInfo.aud || tInfo.azp;
    emailVerified = tInfo.email_verified;
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${params.accessToken.trim()}`, Accept: 'application/json' },
    });
    if (userInfoRes.ok) {
      const uInfo = (await userInfoRes.json()) as {
        sub?: string;
        email_verified?: boolean;
        given_name?: string;
        name?: string;
      };
      sub = uInfo.sub || sub;
      emailVerified = uInfo.email_verified ?? emailVerified;
      givenName = uInfo.given_name;
      fullName = uInfo.name;
    }
  } else {
    throw new Error('Google sign-in token is required');
  }

  if (!sub) {
    throw new Error('Invalid Google account token');
  }
  if (emailVerified !== true && emailVerified !== 'true') {
    throw new Error('Google account email is not verified');
  }
  if (config.googleClientId) {
    const allowed = config.googleClientId.split(',').map((s) => s.trim()).filter(Boolean);
    if (allowed.length > 0 && (!aud || !allowed.includes(aud))) {
      throw new Error('Google token audience mismatch');
    }
  }

  const googleKey = `google:${sub}`;
  const existing = await database.queryOne<UserRow>('SELECT * FROM users WHERE phone = $1', [googleKey]);
  if (!existing && (!params.gender || !params.acceptTerms || !params.confirm18Plus)) {
    return {
      isNewUser: true,
      requiresProfileSetup: true,
      registrationToken: signOnboardingToken(googleKey),
    };
  }

  const cleanName = (params.nickname || givenName || fullName || '').trim().slice(0, 24) || undefined;
  return loginOrCreateVerifiedPhoneUser(
    {
      phone: googleKey,
      nickname: cleanName,
      gender: params.gender,
      languages: params.languages,
      acceptTerms: params.acceptTerms,
      confirm18Plus: params.confirm18Plus,
    },
    database
  );
}

/** Find or register a user after their phone ownership has been verified (OTP or Truecaller). */
export async function loginOrCreateVerifiedPhoneUser(
  params: {
    phone: string;
    nickname?: string;
    gender?: Gender;
    languages?: string[];
    acceptTerms?: boolean;
    confirm18Plus?: boolean;
  },
  database: AppDatabase = db
): Promise<{ user: UserRow; isNewUser: boolean }> {
  const phone = normalizePhone(params.phone);
  const existing = await database.queryOne<UserRow>('SELECT * FROM users WHERE phone = $1', [phone]);
  if (existing) {
    if (existing.deleted_at) {
      throw new Error('This account was deleted. Contact support to restore or use a new number.');
    }
    if (existing.is_banned) {
      throw new Error('Account suspended. You can submit an appeal from the support page.');
    }
    const canAutoOnline = existing.gender !== 'FEMALE' || Boolean(existing.is_verified_host);
    await database.execute('UPDATE users SET is_online = $1 WHERE id = $2', [canAutoOnline ? 1 : 0, existing.id]);
    const refreshed = await database.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [existing.id]);
    return { user: refreshed!, isNewUser: false };
  }

  if (!params.acceptTerms || !params.confirm18Plus) {
    throw new Error('You must accept the Terms of Service and confirm you are 18+ to create an account.');
  }

  const settings = await getPlatformSettings(database);
  const gender: Gender = params.gender ?? 'MALE';
  const role = gender === 'FEMALE' ? 'HOST' : 'CALLER';
  const trialCoins = gender === 'MALE' ? settings.trialBonusCoins : 0;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const handle = `KD-${crypto.randomInt(1000, 9999)}${crypto.randomInt(10, 99)}`;
  const nickname = (params.nickname || `User_${handle.slice(-4)}`).trim().slice(0, 24);
  const languages = JSON.stringify(params.languages?.length ? params.languages : ['ml', 'en']);

  await database.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO users (
        id, phone, public_handle, nickname, gender, role, languages, moods, avatar_id, bio,
        is_verified_host, kyc_status, coin_balance, host_earnings_paise, trust_score,
        is_online, is_busy, is_banned, terms_accepted_at, is_18_plus_confirmed, created_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, '["Chill Talk"]', 'avatar-1', '',
        0, 'NONE', $8, 0, 100,
        $9, 0, 0, $10, 1, $10
      )`,
      [id, phone, handle, nickname, gender, role, languages, trialCoins, gender === 'FEMALE' ? 0 : 1, now]
    );

    if (trialCoins > 0) {
      await tx.execute(
        `INSERT INTO wallet_transactions (id, user_id, ledger_type, tx_type, amount, reference_id, description, created_at)
         VALUES ($1, $2, 'COIN', 'TRIAL_BONUS', $3, $4, 'Welcome free trial coins', $5)`,
        [crypto.randomUUID(), id, trialCoins, id, now]
      );
    }
  });

  const created = await database.queryOne<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
  return { user: created!, isNewUser: true };
}
