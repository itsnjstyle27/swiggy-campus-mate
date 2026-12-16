import type { ReactNode } from 'react'

import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google'

import { ThemeProvider } from '@/components/ThemeProvider'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import './globals.css'

const jakarta = Plus_Jakarta_Sans({ variable: '--font-jakarta', subsets: ['latin'] })
const mono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Mess Shield + Swiggy Attendance',
  description: 'Replace your worst mess meals with ₹99–149 gate drops, and keep a weekly order streak. FFT 2.0 prototype.'
}

export const viewport: Viewport = {
  themeColor: '#ff5200',
  width: 'device-width',
  initialScale: 1
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang='en' className={cn(jakarta.variable, mono.variable, 'antialiased')} suppressHydrationWarning>
      <body className='min-h-dvh'>
        <ThemeProvider attribute='class' defaultTheme='light' enableSystem={false}>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster position='top-center' richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  )
}
