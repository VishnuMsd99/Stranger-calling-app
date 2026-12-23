'use client';

import React from 'react';

const BUDDY_PALETTES = [
  { skin: '#ffc359', shadow: '#ff8a45', ear: '#623dd2', altEyes: false }, // Mango
  { skin: '#ffa8c3', shadow: '#fa6c91', ear: '#7352de', altEyes: true },  // Rose
  { skin: '#85e6d3', shadow: '#44bfae', ear: '#4b45b4', altEyes: false }, // Mint
  { skin: '#c4b5ff', shadow: '#9684f7', ear: '#df526c', altEyes: true },  // Lilac
];

const AVATAR_INDEX: Record<string, number> = {
  'avatar-1': 0,
  'avatar-lotus': 1,
  'avatar-moon': 2,
  'avatar-star': 0,
  'avatar-wave': 2,
  'avatar-petal': 3,
  'avatar-admin': 3,
};

function BuddyGlyph({ variant }: { variant: number }) {
  const palette = BUDDY_PALETTES[((variant % 4) + 4) % 4];
  return (
    <g>
      <path d="M13 69C11 23 83 18 88 63Q95 96 50 95Q8 97 13 69" fill={palette.shadow} />
      <path d="M13 65C15 12 86 16 87 65Q86 89 50 89Q12 90 13 65" fill={palette.skin} />
      <path d="M11 62C6 1 93 3 89 62" stroke="#30234e" fill="none" strokeWidth="8" strokeLinecap="round" />
      <path d="M13 43C20 13 67 3 85 39" stroke="#675784" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <g fill={palette.ear} stroke="#332550" strokeWidth="3.3">
        <rect x="3" y="49" height="26" width="14" rx="7" />
        <rect x="83" y="49" height="26" width="14" rx="7" />
      </g>
      <g fill="#f45954" opacity=".48">
        <ellipse cx="30" cy="65" rx="6" ry="3" />
        <ellipse cx="70" cy="65" rx="6" ry="3" />
      </g>
      <g fill="none" stroke="#312044" strokeLinecap="round" strokeWidth="4">
        {palette.altEyes ? (
          <path d="M29 57q5-9 10 0m21 0q5-9 10 0" />
        ) : (
          <path d="M35 52v6m30-6v6" />
        )}
        <path d="M44 64q6 8 12 0" strokeWidth="3" />
      </g>
      <path d="M28 37q4-5 10-6" fill="none" stroke="#fff" opacity=".65" strokeLinecap="round" strokeWidth="4" />
    </g>
  );
}

function stableIndex(avatarId?: string, nickname?: string): number {
  if (avatarId && avatarId in AVATAR_INDEX) return AVATAR_INDEX[avatarId];
  const seed = (nickname || 'A').charCodeAt(0);
  return seed % 4;
}

export function AvatarArt({
  avatarId,
  nickname,
  size = 48,
}: {
  avatarId?: string;
  nickname: string;
  size?: number;
}) {
  const isPhoto = Boolean(avatarId && (avatarId.startsWith('data:image/') || avatarId.startsWith('https://')));
  const variant = stableIndex(avatarId, nickname);

  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#ffdfb5] ring-1 ring-[#e7e4ed]"
      title={nickname}
    >
      {isPhoto ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={avatarId} alt={nickname} className="h-full w-full object-cover" />
      ) : (
        <svg viewBox="0 0 100 100" className="h-[88%] w-[88%]" aria-hidden="true">
          <BuddyGlyph variant={variant} />
        </svg>
      )}
    </div>
  );
}

/**
 * Center-crops any selected photo to a 256x256 square JPEG so profile avatars
 * keep a consistent size across Host Live, Active Call, and Again screens.
 */
export async function resizeProfilePhoto(file: File, targetSize = 256): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP)');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5 MB');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image'));
      el.src = objectUrl;
    });

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable');

    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function WaveMarkLogo({ size = 34 }: { size?: number }) {
  return (
    <img
      src="/carenlove-icon.png"
      alt="CareNlove"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="inline-block shrink-0 rounded-full object-cover shadow-sm transition-transform duration-200 hover:scale-105"
    />
  );
}

export function BrandWordmark({
  appName = 'CareNlove',
  className = 'text-lg',
}: {
  appName?: string;
  className?: string;
}) {
  if (appName.toLowerCase() === 'carenlove') {
    return (
      <span className={`font-brand font-extrabold tracking-tight ${className}`}>
        <span className="text-[#161224]">Care</span>
        <span className="text-[#f43f5e]">Nlove</span>
      </span>
    );
  }
  return <span className={`font-brand font-extrabold tracking-tight text-[#161224] ${className}`}>{appName}</span>;
}

export function BuddyPairIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 316 145" className={`animate-float-gentle ${className}`} aria-label="Two smiling headphone buddies">
      <g fill="none" stroke="#d3c7ff" opacity=".35">
        <ellipse cx="158" cy="80" rx="165" ry="48" transform="rotate(-9 158 80)" />
        <ellipse cx="158" cy="80" rx="165" ry="48" transform="rotate(9 158 80)" />
      </g>
      <g fill="#fff4b5">
        <path d="M27 22q0 11 10 11-10 0-10 11 0-11-10-11 10 0 10-11M285 82q0 13 12 13-12 0-12 13 0-13-12-13 12 0 12-13M226 6q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7" />
        <circle cx="296" cy="42" r="3" />
        <circle cx="19" cy="92" r="3" />
      </g>
      <ellipse cx="156" cy="126" rx="110" ry="10" fill="#4732a3" opacity=".38" />
      <g transform="translate(43,15) rotate(-12 60 60) scale(1.18)">
        <BuddyGlyph variant={0} />
      </g>
      <g transform="translate(161,24) rotate(11 52 52) scale(1.08)">
        <BuddyGlyph variant={1} />
      </g>
      <g transform="translate(134,4) rotate(-5)">
        <path d="M4 16Q4 0 29 0T54 16Q54 32 30 32L16 39L17 31Q4 29 4 16" fill="white" />
        <path d="M17 14v5m6-9v13m6-16v18m6-15v12m6-8v4" stroke="#7151d6" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function VoiceWave({ active }: { active: boolean }) {
  return (
    <span className="inline-flex h-4 items-center gap-0.5" aria-hidden="true">
      {[0.45, 0.95, 0.65, 1, 0.5].map((h, idx) => (
        <span
          key={idx}
          style={{
            height: `${Math.round(h * 14)}px`,
            animationDelay: `${idx * 120}ms`,
          }}
          className={`w-1 rounded-full bg-current transition-all ${
            active ? 'animate-voice-bar' : 'opacity-75'
          }`}
        />
      ))}
    </span>
  );
}
