import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  const appName = process.env.NEXT_PUBLIC_APP_NAME || 'Webtooliner';
  return {
    name: `${appName} — Voice & Video Discovery`,
    short_name: appName,
    description: 'Anonymous audio, Blur-to-Reveal video, and chat in Indian languages.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a080f',
    theme_color: '#0a080f',
  };
}
