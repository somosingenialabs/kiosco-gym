import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/playfair-display/wght.css'
import '@fontsource-variable/montserrat/wght.css'
import './globals.css'
import { OfflineBanner } from '@/components/ui/OfflineBanner'

export const metadata: Metadata = {
  title: { default: 'One Wellness Club · Kiosco', template: '%s · One Wellness Club' },
  description: 'One Wellness Club · Kiosco y stock',
  applicationName: 'One Kiosco',
  // Modo app en iPhone (Agregar a pantalla de inicio). El ícono sale de src/app/apple-icon.png.
  appleWebApp: { capable: true, title: 'One Kiosco', statusBarStyle: 'black' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: '#0c0c0c',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es-AR" className="h-full antialiased">
      <body className="min-h-dvh">
        {children}
        <OfflineBanner />
      </body>
    </html>
  )
}
