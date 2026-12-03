import type { MetadataRoute } from 'next';
import { seasonalIconPath } from '../lib/brand-season.mjs';

export const dynamic = 'force-dynamic';

export default function manifest(): MetadataRoute.Manifest {
  const now = new Date();
  return {
    id: '/', name: 'Racha Fortalaka', short_name: 'FORTALAKA',
    description: 'App oficial do Racha Fortalaka.', lang: 'pt-BR',
    start_url: '/pwa/abrir', scope: '/', display: 'standalone', orientation: 'any',
    theme_color: '#171717', background_color: '#171717',
    icons: [
      { src: seasonalIconPath('icon-192.png', now), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: seasonalIconPath('icon-512.png', now), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: seasonalIconPath('maskable-192.png', now), sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: seasonalIconPath('maskable-512.png', now), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
