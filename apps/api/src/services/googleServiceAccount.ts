import crypto from 'node:crypto';
import fs from 'node:fs';

export interface GoogleServiceAccount {
  project_id?: string;
  client_email: string;
  private_key: string;
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

export function parseServiceAccountConfig(inlineJson: string, filePath: string): GoogleServiceAccount | null {
  try {
    let raw = inlineJson.trim();
    if (!raw && filePath.trim()) {
      raw = fs.readFileSync(filePath.trim(), 'utf8').trim();
    }
    if (!raw) return null;

    const decoded = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<GoogleServiceAccount>;
    if (!parsed.client_email || !parsed.private_key) return null;

    return {
      project_id: parsed.project_id,
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, '\n'),
    };
  } catch {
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

export async function getGoogleAccessToken(
  sa: GoogleServiceAccount,
  scope: string,
  cacheKey?: string
): Promise<string | null> {
  const key = `${cacheKey || sa.client_email}:${scope}`;
  const cached = tokenCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope,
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

  tokenCache.set(key, {
    token: json.access_token,
    expiresAt: Date.now() + Math.max(60, (json.expires_in ?? 3600) - 300) * 1000,
  });
  return json.access_token;
}
