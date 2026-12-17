'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

import { ArrowUpRight, Home, Loader2, Maximize2, Minimize2, Play, ShoppingBasket, Soup, Trophy, UtensilsCrossed } from 'lucide-react'

import { Brand } from '@/components/app/brand'
import { CartBar, CartClash, OrderBar } from '@/components/app/cart-bar'
import { CampusClock, McpFeed, Students } from '@/components/app/demo-panel'
import { BackHeader, PlaceHeader } from '@/components/app/header'
import { PhoneFrame } from '@/components/app/phone'
import { SourceBanner } from '@/components/app/promo'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Stories, TourProvider, TourSpot, useTour } from '@/components/app/tour'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/sonner'
import { getStudentId } from '@/lib/api'
import { CartProvider } from '@/lib/cart'
import { CHAPTERS } from '@/lib/tour'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

// Swiggy's own tabs, plus League: the one place Attendance and Tiffin are added to the app.
const NAV = [
  { href: '/app', label: 'Swiggy', icon: Home },
  { href: '/app/order', label: 'Food', icon: UtensilsCrossed },
  { href: '/app/instamart', label: 'Instamart', icon: ShoppingBasket },
  { href: '/app/dineout', label: 'Dineout', icon: Soup },
  { href: '/app/league', label: 'League', icon: Trophy }
]
const OPEN = ['/app/start', '/app/onboarding'] // before sign-in: no header, no tabs
const OWN_HEADER = ['/app/restaurant', '/app/track'] // these two draw their own, over a picture
const TITLES: Record<string, { title: string; sub?: string; back: string }> = {
  '/app/attendance': {
    title: 'Attendance',
    sub: 'Every order and Tiffin meal counts',
    back: '/app/league'
  },
  '/app/tiffin': {
    title: 'Swiggy Tiffin',
    sub: 'Skip by 9 pm the night before, pay nothing',
    back: '/app/league'
  },
  '/app/rewards': { title: 'Rewards', back: '/app/league' },
  '/app/wallet': { title: 'Tiffin wallet', back: '/app/league' },
  '/app/cart': { title: 'Your cart', back: '/app/order' },
  '/app/orders': { title: 'Your orders', back: '/app/profile' },
  '/app/profile': { title: 'Profile', back: '/app' }
}

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <CartProvider>
      <TourProvider>
        <Stage>{children}</Stage>
      </TourProvider>
    </CartProvider>
  )
}

function Stage({ children }: { children: ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const tour = useTour()
  const [sid, setSid] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const [life, setLife] = useState(0) // a reset or another student starts every screen afresh
  const me = useApi<any>(sid ? '/me' : null)
  const clock = useApi<{ now: string }>('/clock')
  const open = OPEN.includes(path)
  const waiting = tour.loading !== null

  useEffect(() => {
    const read = () => {
      setSid(getStudentId())
      setReady(true)
      setLife(n => n + 1)
    }
    read()
    window.addEventListener('league:student', read)
    window.addEventListener('league:reset', read)
    return () => {
      window.removeEventListener('league:student', read)
      window.removeEventListener('league:reset', read)
    }
  }, [])

  const mine = me.data?.id === sid ? me.data : null
  const refused = me.error?.status === 401
  useEffect(() => {
    if (!ready || open || waiting || new URLSearchParams(window.location.search).has('demo')) return
    if (!sid || refused) router.replace('/app/start')
    else if (mine && !mine.onboarded) router.replace('/app/onboarding')
  }, [ready, sid, open, waiting, mine, refused, router])

  const main = useScrollMemory(path)
  const tab = NAV.some(n => n.href === path)
  const page = TITLES[path]
  const signedIn = Boolean(ready && mine?.onboarded)
  const flush = path === '/app' || OWN_HEADER.some(p => path.startsWith(p)) // pictures run to the edge

  return (
    <div className='stage'>
      <aside className='no-scrollbar -mx-4 hidden flex-col overflow-y-auto px-4 frame:flex' aria-label='Guided demo'>
        <div className='mb-4 flex items-center justify-between gap-2 py-1 pr-1 pl-2'>
          <Link href='/'>
            <Brand sub={false} />
          </Link>
          <FullScreen />
        </div>
        <div className='my-auto'>
          <Stories />
          {!tour.run && (
            <div className='px-2 pt-4'>
              <Button variant='brand' className='h-12 w-full rounded-2xl text-[15px] font-bold' disabled={waiting} onClick={() => tour.start(CHAPTERS[0].key, true)}>
                {waiting ? <Loader2 className='animate-spin' /> : <Play className='fill-current' />}{' '}
                {tour.finished.length === CHAPTERS.length ? 'Play them again' : `Play all ${CHAPTERS.length} stories`}
              </Button>
              {tour.finished.length === CHAPTERS.length ? (
                <Button variant='outline' className='mt-2 h-12 w-full rounded-2xl text-[15px] font-bold' render={<Link href='/ops' />}>
                  Now see Swiggy’s side <ArrowUpRight />
                </Button>
              ) : (
                <p className='text-muted-foreground mt-2.5 text-center text-xs'>Or just use the phone. Everything in it works.</p>
              )}
            </div>
          )}
        </div>
      </aside>

      <PhoneFrame now={clock.data?.now} tone={path === '/app' || open ? 'brand' : 'plain'}>
        {setDock => (
          <>
            {!open && (tab ? <PlaceHeader me={mine} brand={path === '/app'} onDemo={() => setDemoOpen(true)} /> : page && <BackHeader title={page.title} sub={page.sub} fallback={page.back} />)}
            {!open && <SourceBanner />}

            <main ref={main} className={cn('relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain', !flush && 'px-4 pt-4 pb-6')}>
              {open || signedIn ? (
                <div key={life}>{children}</div>
              ) : me.error && !refused ? (
                <ErrorBlock message={me.error.message} onRetry={me.reload} />
              ) : (
                <LoadingBlock rows={4} className={flush ? 'p-4' : ''} />
              )}
            </main>

            <div ref={setDock} className='bg-background relative z-20 shrink-0' />
            {signedIn && !open && <OrderBar path={path} />}
            {signedIn && !open && <CartBar path={path} />}
            <CartClash />

            {tab && (
              <nav aria-label='Main' className='bg-card relative z-20 grid shrink-0 grid-cols-5 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--border)] frame:pb-2'>
                {NAV.map(n => {
                  const active = path === n.href
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      data-tour={`nav-${n.label.toLowerCase()}`}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex flex-col items-center gap-0.5 pt-2.5 pb-2 text-[11px] font-bold transition-colors',
                        active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {active && <span className='bg-primary absolute top-0 h-[3px] w-10 rounded-b-full' />}
                      <n.icon className='size-[21px]' strokeWidth={active ? 2.5 : 2} />
                      {n.label}
                    </Link>
                  )
                })}
              </nav>
            )}

            <TourSpot />
            <Toaster position='top-center' richColors offset={{ top: 52 }} mobileOffset={{ top: 60 }} />
            <Sheet open={demoOpen} onOpenChange={setDemoOpen}>
              <SheetContent side='bottom' className='gap-6 p-5'>
                <SheetHeader className='p-0'>
                  <SheetTitle className='text-lg font-extrabold'>Guided demo</SheetTitle>
                </SheetHeader>
                <div className='frame:hidden'>
                  <Stories onStart={() => setDemoOpen(false)} />
                </div>
                <CampusClock />
                <Students onPick={() => setDemoOpen(false)} />
              </SheetContent>
            </Sheet>
          </>
        )}
      </PhoneFrame>

      <aside className='hidden flex-col gap-5 overflow-hidden py-1 rails:flex' aria-label='Demo controls'>
        <CampusClock />
        <Students />
        <McpFeed limit={8} />
        <Link href='/ops' className='text-primary mt-auto flex shrink-0 items-center gap-1 text-[13px] font-bold underline-offset-4 hover:underline'>
          See Swiggy’s side <ArrowUpRight className='size-4' />
        </Link>
      </aside>
    </div>
  )
}

/** For presenting: the browser's own bars go away and the phone grows into the space. */
function FullScreen() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const read = () => setOn(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', read)
    return () => document.removeEventListener('fullscreenchange', read)
  }, [])
  const Icon = on ? Minimize2 : Maximize2
  return (
    <button
      type='button'
      onClick={() => (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
      className='text-muted-foreground hover:text-foreground hover:bg-foreground/5 flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold whitespace-nowrap'
    >
      <Icon className='size-3.5' strokeWidth={2.5} /> {on ? 'Exit' : 'Full screen'}
    </button>
  )
}

/** The page scrolls inside the phone, so going back to a list has to put it where it was. */
function useScrollMemory(path: string) {
  const main = useRef<HTMLElement>(null)
  const seen = useRef<Record<string, number>>({})
  const back = useRef(false)
  useEffect(() => {
    const on = () => {
      back.current = true
    }
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  useEffect(() => {
    const el = main.current
    if (!el) return
    const goal = back.current ? (seen.current[path] ?? 0) : 0
    back.current = false
    el.scrollTop = goal
    // The list may still be loading: keep trying for a moment.
    let tries = goal > 0 ? 40 : 0
    const t = setInterval(() => {
      if (tries-- <= 0 || el.scrollTop >= goal - 2) return clearInterval(t)
      el.scrollTop = goal
    }, 30)
    const save = () => {
      seen.current[path] = el.scrollTop
    }
    el.addEventListener('scroll', save, { passive: true })
    return () => {
      clearInterval(t)
      el.removeEventListener('scroll', save)
    }
  }, [path])
  return main
}
