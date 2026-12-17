import type { ReactNode } from 'react'

import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google'

import { ThemeProvider } from '@/components/ThemeProvider'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import './globals.css'

const jakarta = Plus_Jakarta_Sans({ variable: '--font-jakarta', subsets: ['latin'] })
const mono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Swiggy Campus League',
  description: 'Attendance rewards students for ordering regularly. Tiffin gives them good, planned meals at a clear price. Student prototype.'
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
        </ThemeProvider>
      </body>
    </html>
  )
}
