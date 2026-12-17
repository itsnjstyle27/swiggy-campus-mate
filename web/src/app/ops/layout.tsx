'use client'

import type { ReactNode } from 'react'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { Bike, Brain, CalendarRange, ClipboardList, FlaskConical, LayoutDashboard, PlugZap, Smartphone, Store, Wallet } from 'lucide-react'

import { Brand } from '@/components/app/brand'
import { Toaster } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/ops', label: 'Overview', icon: LayoutDashboard },
  { href: '/ops/night-before', label: 'Night-before count', icon: ClipboardList },
  { href: '/ops/forecast', label: 'Demand forecast', icon: CalendarRange },
  { href: '/ops/drops', label: 'Gate drops', icon: Bike },
  { href: '/ops/partners', label: 'Partners', icon: Store },
  { href: '/ops/pilot', label: 'Pilot results', icon: FlaskConical },
  { href: '/ops/economics', label: 'Economics', icon: Wallet },
  { href: '/ops/model', label: 'Menu model', icon: Brain },
  { href: '/ops/mcp', label: 'Swiggy MCP', icon: PlugZap }
]

export default function OpsLayout({ children }: { children: ReactNode }) {
  const path = usePathname()
  return (
    <div className='flex min-h-dvh'>
      <aside className='bg-card sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r p-4 md:flex'>
        <Link href='/' className='mb-1 px-2'>
          <Brand />
        </Link>
        <p className='text-muted-foreground mb-6 px-2 text-[11px] font-semibold'>Ops console for the Swiggy team</p>
        <nav aria-label='Ops' className='space-y-0.5'>
          {NAV.map(n => {
            const active = n.href === '/ops' ? path === '/ops' : path.startsWith(n.href)
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                  active ? 'bg-accent text-primary font-semibold' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <n.icon className='size-4' /> {n.label}
              </Link>
            )
          })}
        </nav>
        <div className='mt-auto space-y-2'>
          <Link href='/app' className='hover:bg-muted flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm font-semibold'>
            <Smartphone className='size-4' /> Student app
          </Link>
          <p className='text-muted-foreground px-1 text-[10px] leading-snug'>Prototype. All data simulated. Not affiliated with or approved by Swiggy.</p>
        </div>
      </aside>
      <div className='min-w-0 flex-1'>
        <nav aria-label='Ops' className='bg-card no-scrollbar sticky top-0 z-20 flex gap-1 overflow-x-auto border-b px-3 py-2 md:hidden'>
          {NAV.map(n => (
            <Link
              key={n.href}
              href={n.href}
              className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold', (n.href === '/ops' ? path === '/ops' : path.startsWith(n.href)) ? 'bg-accent text-primary' : 'text-muted-foreground')}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <main className='mx-auto max-w-6xl p-5 md:p-8'>{children}</main>
        <Toaster position='top-center' richColors closeButton />
      </div>
    </div>
  )
}
