import { config } from '../config';
import { db } from '../db/adapter';
import { getGoogleAccessToken, GoogleServiceAccount, parseServiceAccountConfig } from './googleServiceAccount';

let cachedServiceAccount: GoogleServiceAccount | null | undefined;

function getServiceAccount(): GoogleServiceAccount | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;
  cachedServiceAccount = parseServiceAccountConfig(
    config.firebaseServiceAccountJson,
    config.firebaseServiceAccountPath
  );
  if (cachedServiceAccount && !cachedServiceAccount.project_id) {
    cachedServiceAccount = null;
  }
  return cachedServiceAccount;
}

export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; data?: Record<string, string> }
): Promise<void> {
  const sa = getServiceAccount();
  if (!sa || !sa.project_id) return;

  const row = await db.queryOne<{ fcm_token: string }>(
    'SELECT fcm_token FROM user_push_tokens WHERE user_id = $1',
    [userId]
  );
  if (!row?.fcm_token) return;

  const accessToken = await getGoogleAccessToken(
    sa,
    'https://www.googleapis.com/auth/firebase.messaging',
    `fcm:${sa.project_id}`
  );
  if (!accessToken) return;

  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        token: row.fcm_token,
        notification: {
          title: payload.title,
          body: payload.body,
        },
        android: {
          priority: 'high',
          notification: {
            sound: 'default',
            channel_id: 'carenlove_calls',
          },
        },
        data: payload.data ?? {},
      },
    }),
  });

  if (res.status === 404) {
    await db.execute('DELETE FROM user_push_tokens WHERE user_id = $1', [userId]).catch(() => undefined);
  }
}

export function sendIncomingCallPush(
  calleeId: string,
  info: { callId: string; callType: 'AUDIO' | 'VIDEO'; callerAlias: string }
): void {
  const modeLabel = info.callType === 'VIDEO' ? 'video' : 'voice';
  sendPushToUser(calleeId, {
    title: 'Incoming CareNlove Call',
    body: `${info.callerAlias} is requesting a ${modeLabel} call`,
    data: {
      type: 'INCOMING_CALL',
      callId: info.callId,
      callType: info.callType,
    },
  }).catch(() => undefined);
}

export function sendMissedCallPush(
  calleeId: string,
  info: { callId: string; callType: 'AUDIO' | 'VIDEO'; callerAlias: string }
): void {
  const modeLabel = info.callType === 'VIDEO' ? 'video' : 'voice';
  sendPushToUser(calleeId, {
    title: 'Missed CareNlove Call',
    body: `${info.callerAlias} tried calling you (${modeLabel}). Tap to view Calls.`,
    data: {
      type: 'MISSED_CALL',
      callId: info.callId,
      callType: info.callType,
    },
  }).catch(() => undefined);
}

export interface NotificationTemplateDef {
  id: string;
  label: string;
  audience: 'ALL' | 'MALE' | 'FEMALE';
  title: string;
  body: string;
}

export const ADMIN_NOTIFICATION_TEMPLATES: NotificationTemplateDef[] = [
  {
    id: 'night_bonus',
    label: 'Night ₹5/min Audio Bonus (Girls)',
    audience: 'FEMALE',
    title: 'Night Bonus Live: ₹5/min Audio!',
    body: '12 AM – 6 AM IST bonus is active. Go Online now to earn ₹5/min on audio & ₹16/min on video.',
  },
  {
    id: 'daily_free_hearts',
    label: 'Daily Free Hearts Reminder (Boys)',
    audience: 'MALE',
    title: 'Claim Your Daily Free Hearts!',
    body: 'Open CareNlove Wallet and tap Claim Daily Free Hearts before midnight.',
  },
  {
    id: 'hosts_live',
    label: 'Verified Hosts Live Now (Boys)',
    audience: 'MALE',
    title: 'Verified Hosts Are Online Now',
    body: 'Malayalam, Tamil & Hindi hosts are live now. First 15s free vibe check awaits!',
  },
  {
    id: 'streak_bonus',
    label: 'Daily +₹50 Streak Reminder (Girls)',
    audience: 'FEMALE',
    title: 'Unlock +₹50 Daily Streak Bonus',
    body: 'Complete 4 hours (240 paid mins) today and claim your extra ₹50 reward in Earnings.',
  },
];

export async function broadcastTemplatePush(params: {
  audience: 'ALL' | 'MALE' | 'FEMALE';
  title: string;
  body: string;
  templateId?: string;
}): Promise<{ targetUsers: number; tokenUsers: number; userIds: string[] }> {
  const genderFilter = params.audience === 'ALL' ? '' : `AND u.gender = '${params.audience}'`;
  const users = await db.query<{ id: string }>(
    `SELECT id FROM users u WHERE u.is_banned = 0 AND u.deleted_at IS NULL ${genderFilter}`
  );
  const tokenRows = await db.query<{ user_id: string }>(
    `SELECT t.user_id
     FROM user_push_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE u.is_banned = 0 AND u.deleted_at IS NULL ${genderFilter}`
  );

  for (const row of tokenRows) {
    sendPushToUser(row.user_id, {
      title: params.title,
      body: params.body,
      data: {
        type: 'ADMIN_TEMPLATE',
        templateId: params.templateId ?? 'custom',
      },
    }).catch(() => undefined);
  }

  return {
    targetUsers: users.length,
    tokenUsers: tokenRows.length,
    userIds: users.map((u) => u.id),
  };
}
