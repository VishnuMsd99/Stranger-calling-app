import crypto from 'node:crypto';
import fs from 'node:fs';
import { config } from '../config';
import { db } from '../db/adapter';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedServiceAccount: ServiceAccount | null | undefined;
let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function getServiceAccount(): ServiceAccount | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;
  try {
    let raw = config.firebaseServiceAccountJson.trim();
    if (!raw && config.firebaseServiceAccountPath) {
      raw = fs.readFileSync(config.firebaseServiceAccountPath, 'utf8').trim();
    }
    if (!raw) {
      cachedServiceAccount = null;
      return null;
    }
    const decoded = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<ServiceAccount>;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      cachedServiceAccount = null;
      return null;
    }
    cachedServiceAccount = {
      project_id: parsed.project_id,
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, '\n'),
    };
    return cachedServiceAccount;
  } catch {
    cachedServiceAccount = null;
    return null;
  }
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getFcmAccessToken(sa: ServiceAccount): Promise<string | null> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt) {
    return cachedAccessToken.token;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  if (!tokenRes.ok) return null;
  const json = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;

  cachedAccessToken = {
    token: json.access_token,
    expiresAt: Date.now() + Math.max(60, (json.expires_in ?? 3600) - 300) * 1000,
  };
  return json.access_token;
}

export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; data?: Record<string, string> }
): Promise<void> {
  const sa = getServiceAccount();
  if (!sa) return;

  const row = await db.queryOne<{ fcm_token: string }>(
    'SELECT fcm_token FROM user_push_tokens WHERE user_id = $1',
    [userId]
  );
  if (!row?.fcm_token) return;

  const accessToken = await getFcmAccessToken(sa);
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
