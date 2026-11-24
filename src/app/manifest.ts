import type { MetadataRoute } from 'next'

// Colores = tokens de marca de globals.css (--color-ink). Sin service worker: la app no guarda datos sin conexión.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/kiosk',
    name: 'One Wellness Club · Kiosco',
    short_name: 'One Kiosco',
    description: 'One Wellness Club · Kiosco y stock',
    lang: 'es-AR',
    dir: 'ltr',
    start_url: '/kiosk',
    scope: '/',
    display: 'standalone',
    background_color: '#0c0c0c',
    theme_color: '#0c0c0c',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
