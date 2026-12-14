import { AccessToken } from 'livekit-server-sdk';
import { config } from '../config';

export interface MediaSessionInfo {
  mode: 'livekit' | 'webrtc-relay';
  roomName: string;
  livekitUrl: string | null;
  token: string | null;
}

export function isLiveKitConfigured(): boolean {
  return Boolean(config.livekitUrl && config.livekitApiKey && config.livekitApiSecret);
}

/**
 * Generates an encrypted LiveKit SFU room token when LiveKit is configured on VPS,
 * or falls back to Socket.IO WebRTC signaling mode for zero-dependency local dev.
 */
export async function createMediaSession(
  roomName: string,
  participantIdentity: string,
  participantName: string
): Promise<MediaSessionInfo> {
  if (!isLiveKitConfigured()) {
    return {
      mode: 'webrtc-relay',
      roomName,
      livekitUrl: null,
      token: null,
    };
  }

  const at = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
    identity: participantIdentity,
    name: participantName,
    ttl: '2h',
  });
  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();
  return {
    mode: 'livekit',
    roomName,
    livekitUrl: config.livekitUrl,
    token,
  };
}
