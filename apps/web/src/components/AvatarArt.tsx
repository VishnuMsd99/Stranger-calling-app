'use client';

import React from 'react';

const AVATAR_THEMES: Record<string, { bg: string; fg: string; accent: string }> = {
  'avatar-lotus': { bg: '#2A1829', fg: '#FF7A9E', accent: '#F2B84B' },
  'avatar-moon': { bg: '#162033', fg: '#7CC4FF', accent: '#2EE6B8' },
  'avatar-star': { bg: '#251D12', fg: '#F2B84B', accent: '#FF5E3A' },
  'avatar-wave': { bg: '#13262A', fg: '#2EE6B8', accent: '#7CC4FF' },
  'avatar-petal': { bg: '#261724', fg: '#D494FF', accent: '#FF5E3A' },
  'avatar-1': { bg: '#1F1A2E', fg: '#FF5E3A', accent: '#F2B84B' },
};

export function AvatarArt({
  avatarId,
  nickname,
  size = 48,
}: {
  avatarId?: string;
  nickname: string;
  size?: number;
}) {
  const theme = AVATAR_THEMES[avatarId || 'avatar-1'] || AVATAR_THEMES['avatar-1'];
  const initials = nickname.slice(0, 2).toUpperCase();

  return (
    <div
      style={{ width: size, height: size, backgroundColor: theme.bg }}
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-1 ring-white/15"
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-45" aria-hidden="true">
        <circle cx="50" cy="14" r="18" fill={theme.accent} opacity="0.35" />
        <circle cx="12" cy="54" r="22" fill={theme.fg} opacity="0.28" />
      </svg>
      <span style={{ color: theme.fg }} className="relative text-sm font-bold tracking-tight">
        {initials}
      </span>
    </div>
  );
}

export function VoiceWave({ active }: { active: boolean }) {
  return (
    <span className="inline-flex h-3.5 items-end gap-0.5" aria-hidden="true">
      {[0.55, 1, 0.7, 0.9, 0.5].map((h, idx) => (
        <span
          key={idx}
          style={{
            height: active ? undefined : `${Math.round(h * 12)}px`,
            animationDelay: `${idx * 120}ms`,
          }}
          className={`w-0.5 rounded-full bg-current transition-all ${
            active ? 'animate-voice-bar h-3' : 'opacity-75'
          }`}
        />
      ))}
    </span>
  );
}
