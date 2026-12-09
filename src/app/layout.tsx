import type { Metadata } from 'next'
import './globals.css'
import { AuthProvider } from '@/components/providers/AuthProvider'
import { LanguageProvider } from '@/components/providers/LanguageProvider'

export const metadata: Metadata = {
  title: 'Royal Taj Electronic - Electronics Retail ERP',
  description: 'Multi-Brand Electronics Showroom Management System for Walton, Singer, Beko and more',
  other: {
    google: 'notranslate',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="bn" className="h-full antialiased notranslate" translate="no" suppressHydrationWarning>
      <body
        className="min-h-full flex flex-col font-sans bg-slate-50 text-slate-900 notranslate"
        translate="no"
        suppressHydrationWarning
      >
        <LanguageProvider>
          <AuthProvider>{children}</AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  )
}
