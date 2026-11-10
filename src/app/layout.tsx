import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/inter'
import '@fontsource-variable/bricolage-grotesque'
import './globals.css'

export const metadata: Metadata = {
  title: 'Shithead – Kartenspiel',
  description: 'Multiplayer Shithead Kartenspiel',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg', apple: '/icon-180.png' },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Shithead',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#03200f',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <div className="felt" aria-hidden />
        {children}
      </body>
    </html>
  )
}
