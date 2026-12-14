import { AccessToken } from 'livekit-server-sdk';
import { config } from '../config';

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface MediaSessionInfo {
  mode: 'livekit' | 'webrtc-relay';
  roomName: string;
  livekitUrl: string | null;
  token: string | null;
  iceServers: IceServerConfig[];
}

export function isLiveKitConfigured(): boolean {
  return Boolean(config.livekitUrl && config.livekitApiKey && config.livekitApiSecret);
}

export function getIceServers(): IceServerConfig[] {
  const servers: IceServerConfig[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  if (config.turnUrl) {
    servers.push({
      urls: config.turnUrl.split(',').map((u) => u.trim()),
      ...(config.turnUsername ? { username: config.turnUsername } : {}),
      ...(config.turnCredential ? { credential: config.turnCredential } : {}),
    });
  }
  return servers;
}

/**
 * Generates an encrypted LiveKit SFU room token when LiveKit is configured,
 * or falls back to Socket.IO WebRTC signaling mode with configured STUN/TURN servers.
 */
export async function createMediaSession(
  roomName: string,
  participantIdentity: string,
  participantName: string
): Promise<MediaSessionInfo> {
  const iceServers = getIceServers();

  if (!isLiveKitConfigured()) {
    return {
      mode: 'webrtc-relay',
      roomName,
      livekitUrl: null,
      token: null,
      iceServers,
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
    iceServers,
  };
}
