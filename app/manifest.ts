import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EDL Together',
    short_name: 'EDL Together',
    description: "Étude et révision du Coran en groupe, page par page (mushaf de Médine)",
    start_url: '/',
    display: 'standalone',
    background_color: '#f6f0e2',
    theme_color: '#1f5f4a',
    lang: 'fr',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
