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
