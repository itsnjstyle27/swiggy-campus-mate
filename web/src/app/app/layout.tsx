'use client'

import { useEffect, useState, type ReactNode } from 'react'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

import { CalendarClock, ChevronDown, Home, MapPin, ShieldCheck, ShoppingBasket, Soup, UtensilsCrossed } from 'lucide-react'

import { DemoPanel } from '@/components/app/demo-panel'
import { SourceBanner } from '@/components/app/promo'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { getStudentId } from '@/lib/api'
import { useApi } from '@/lib/use-api'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { cn } from '@/lib/utils'

// Swiggy's own tabs, plus Campus: the one place Mess Shield and Attendance are added to the app.
const NAV = [
  { href: '/app', label: 'Swiggy', icon: Home, match: ['/app'] },
  { href: '/app/order', label: 'Food', icon: UtensilsCrossed, match: ['/app/order'] },
  { href: '/app/instamart', label: 'Instamart', icon: ShoppingBasket, match: ['/app/instamart'] },
  { href: '/app/dineout', label: 'Dineout', icon: Soup, match: ['/app/dineout'] },
  { href: '/app/campus', label: 'Campus', icon: ShieldCheck, match: ['/app/campus', '/app/mess-shield', '/app/attendance', '/app/wallet'], isNew: true }
]

const OPEN_ROUTES = ['/app/start', '/app/onboarding']

export default function StudentLayout({ children }: { children: ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const [sid, setSid] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const me = useApi<any>(sid ? '/me' : null)

  useEffect(() => {
    const read = () => {
      setSid(getStudentId())
      setReady(true)
    }
    read()
    window.addEventListener('ms:student', read)
    return () => window.removeEventListener('ms:student', read)
  }, [])

  useEffect(() => {
    if (!ready) return
    if (!sid && !OPEN_ROUTES.includes(path)) router.replace('/app/start')
  }, [ready, sid, path, router])

  useEffect(() => {
    if (me.data && !me.data.onboarded && !OPEN_ROUTES.includes(path)) router.replace('/app/onboarding')
    if (me.error?.status === 401 && !OPEN_ROUTES.includes(path)) router.replace('/app/start')
  }, [me.data, me.error, path, router])

  const bare = OPEN_ROUTES.includes(path)

  return (
    <div className='flex min-h-dvh justify-center gap-6 lg:items-start lg:py-6'>
      <div
        className={cn(
          'bg-background relative flex min-h-dvh w-full max-w-[440px] flex-col',
          'lg:h-[calc(100dvh-3rem)] lg:min-h-0 lg:overflow-hidden lg:rounded-[28px] lg:border lg:shadow-2xl'
        )}
      >
        {!bare && (
          <header className='bg-card/90 sticky top-0 z-30 flex items-center gap-3 border-b px-4 py-3 backdrop-blur'>
            <Link href='/app/profile' className='min-w-0 flex-1' aria-label='Delivery location and profile'>
              <p className='flex items-center gap-1 text-[15px] leading-tight font-extrabold'>
                <MapPin className='text-primary size-[18px] shrink-0' strokeWidth={2.4} fill='currentColor' stroke='white' />
                <span className='truncate'>{me.data ? me.data.hostel_name : ' '}</span>
                <ChevronDown className='size-4 shrink-0' />
              </p>
              <p className='text-muted-foreground truncate pl-[22px] text-xs'>{me.data ? `Drops at ${me.data.hostel_gate}` : ' '}</p>
            </Link>
            <button
              type='button'
              onClick={() => setDemoOpen(true)}
              className='hover:bg-muted flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold lg:hidden'
              aria-label='Open demo controls'
            >
              <CalendarClock className='text-primary size-3.5' /> Demo
            </button>
            <Link
              href='/app/profile'
              aria-label='Profile'
              className='bg-accent text-primary grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold'
            >
              {me.data ? me.data.name.slice(0, 1).toUpperCase() : ''}
            </Link>
          </header>
        )}
        {!bare && <SourceBanner />}

        <main className={cn('flex-1 px-4 pt-4 lg:overflow-y-auto', bare ? 'pb-8' : 'pb-28')}>
          {bare || (ready && sid && me.data?.onboarded) ? (
            children
          ) : me.error && me.error.status !== 401 ? (
            <ErrorBlock message={me.error.message} onRetry={me.reload} />
          ) : (
            <LoadingBlock rows={3} />
          )}
        </main>

        {!bare && (
          <nav
            aria-label='Main'
            className='bg-card/95 fixed inset-x-0 bottom-0 z-30 mx-auto grid max-w-[440px] grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur lg:absolute'
          >
            {NAV.map(n => {
              const active = n.href === '/app' ? path === '/app' : n.match.some(m => path.startsWith(m))
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span className='relative'>
                    <n.icon className='size-5' strokeWidth={active ? 2.4 : 2} />
                    {n.isNew && <span className='bg-primary ring-card absolute -top-0.5 -right-1 size-2 rounded-full ring-2' aria-hidden />}
                  </span>
                  {n.label}
                </Link>
              )
            })}
          </nav>
        )}
      </div>

      <aside className='hidden w-[300px] shrink-0 lg:block'>
        <div className='sticky top-6 space-y-3'>
          <DemoPanel studentId={sid} />
          <Link href='/ops' className='text-muted-foreground hover:text-foreground block text-center text-xs font-semibold underline-offset-4 hover:underline'>
            Open the Swiggy ops console →
          </Link>
        </div>
      </aside>

      <Sheet open={demoOpen} onOpenChange={setDemoOpen}>
        <SheetContent side='bottom' className='max-h-[85dvh] overflow-y-auto rounded-t-3xl p-5'>
          <SheetHeader className='p-0'>
            <SheetTitle>Demo controls</SheetTitle>
          </SheetHeader>
          <DemoPanel studentId={sid} compact />
        </SheetContent>
      </Sheet>
    </div>
  )
}
