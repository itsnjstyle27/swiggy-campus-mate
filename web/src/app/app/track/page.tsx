'use client'

// A live order. The map is the campus of the demo: the rider follows a real road path from the restaurant to the student's gate.

import { useEffect, useRef, useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { ArrowLeft, Bike, Check, ChevronRight, Home, Store } from 'lucide-react'

import { Art, DishTile } from '@/components/app/art'
import { Empty } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { dishArt } from '@/lib/art'
import { rupees } from '@/lib/format'
import { STAGES, stopTracking, useTracking } from '@/lib/tracking'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

// Every route starts on Campus Road and follows the drawn roads to one of the gates.
const ROUTES: Record<string, string> = {
  h1: 'M 352 46 H 236 Q 226 46 226 56 V 104 Q 226 114 216 114 H 92',
  h2: 'M 352 46 H 236 Q 226 46 226 56 V 104 Q 226 114 236 114 H 304 V 150',
  h3: 'M 352 46 H 236 Q 226 46 226 56 V 208 Q 226 218 216 218 H 92',
  h4: 'M 352 46 H 236 Q 226 46 226 56 V 208 Q 226 218 236 218 H 304',
  pg1: 'M 352 46 H 110 V 70'
}

export default function TrackPage() {
  const router = useRouter()
  const t = useTracking()
  const me = useApi<any>('/me')
  const a = useApi<any>('/league').data
  if (!t.order)
    return (
      <div className='pt-16'>
        <Empty
          art='bag'
          title='No order on its way'
          action={
            <Button variant='brand' className='h-11 rounded-xl px-6' render={<Link href='/app/order' />}>
              Order now
            </Button>
          }
        />
      </div>
    )
  const there = t.progress >= 1
  return (
    <div className='flex min-h-full flex-col'>
      <div className='relative'>
        <button
          type='button'
          aria-label='Back'
          onClick={() => router.push('/app')}
          className='bg-card absolute top-3 left-3 z-10 grid size-10 place-items-center rounded-full shadow-md'
        >
          <ArrowLeft className='size-5' strokeWidth={2.4} />
        </button>
        <CampusMap hostel={me.data?.hostel_id ?? 'h4'} progress={Math.min(1, Math.max(0, (t.progress - 0.4) / 0.46))} />
      </div>

      <div className='bg-background relative -mt-6 flex-1 space-y-4 rounded-t-[1.75rem] px-4 pt-5 pb-6'>
        <div className='flex items-end justify-between gap-3' data-tour='eta'>
          <div>
            <h1 className='text-[24px] leading-tight font-extrabold tracking-tight'>{STAGES[t.stage].title}</h1>
            <p className='text-muted-foreground text-[14px]'>{STAGES[t.stage].sub}</p>
          </div>
          {!there && (
            <p className='bg-primary rounded-2xl px-3.5 py-2 text-center leading-none text-white'>
              <span className='tabular block text-[24px] font-extrabold'>{t.minutesLeft}</span>
              <span className='text-[11px] font-bold'>min</span>
            </p>
          )}
        </div>

        <ol className='flex gap-1.5' aria-label='Progress'>
          {STAGES.map((s, i) => (
            <li key={s.title} className='flex-1' aria-current={i === t.stage ? 'step' : undefined}>
              <span className={cn('block h-1.5 rounded-full transition-colors duration-500', i <= t.stage ? 'bg-primary' : 'bg-foreground/10')} />
              <span className={cn('mt-1.5 block text-[10.5px] leading-tight font-bold', i <= t.stage ? 'text-foreground' : 'text-muted-foreground')}>{s.title.replace('Order confirmed', 'Confirmed').replace('Being prepared', 'Cooking')}</span>
            </li>
          ))}
        </ol>

        <section className='tile p-4'>
          <p className='flex items-center justify-between gap-2'>
            <span className='text-[15px] font-extrabold'>{t.order.restaurant}</span>
            <span className='tabular text-[14px] font-bold'>{rupees(t.order.paid)} paid</span>
          </p>
          <ul className='mt-2.5 space-y-2'>
            {t.order.items.map(i => (
              <li key={i.id} className='flex items-center gap-3 text-[14px] font-semibold'>
                <DishTile name={dishArt(i.id, i.name)} size={46} className='rounded-xl' />
                <span className='flex-1'>{i.name}</span>
                <span className='text-muted-foreground'>x{i.quantity}</span>
              </li>
            ))}
          </ul>
        </section>

        {a?.enrolled && (
          <Link href='/app/league' className='tile block p-4' data-tour='standing'>
            <span className='flex items-center justify-between'>
              <span className='text-[15px] font-extrabold'>You in the League</span>
              <ChevronRight className='text-muted-foreground size-5' />
            </span>
            <span className='mt-2 grid grid-cols-3 text-center'>
              {[
                { art: 'flame', n: String(a.streak), what: a.streak === 1 ? 'week streak' : 'weeks in a row' },
                { art: 'trophy', n: String(a.run.days), what: a.run.days === 1 ? 'day Run' : 'days in a row' },
                a.badge ? { art: `medal-${a.badge.key}`, n: a.badge.name, what: `${a.streak_orders} orders` } : { art: 'medal-bronze', n: String(a.streak_orders), what: 'of 5 to Bronze' }
              ].map(x => (
                <span key={x.art} className='flex flex-col items-center'>
                  <Art name={x.art} size={64} />
                  <b className='tabular mt-1 text-[18px] leading-tight font-extrabold'>{x.n}</b>
                  <span className='text-muted-foreground text-[12px]'>{x.what}</span>
                </span>
              ))}
            </span>
          </Link>
        )}

        {there ? (
          <Button
            variant='brand'
            className='h-12 w-full rounded-2xl text-base font-bold'
            onClick={() => {
              stopTracking()
              router.push('/app')
            }}
          >
            <Check strokeWidth={3} /> Got it
          </Button>
        ) : (
          <p className='text-muted-foreground px-1 text-xs'>Simulated: one second here is about a minute on the road.</p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the campus */

const GATES: Record<string, { x: number; y: number; label: string }> = {
  h1: { x: 92, y: 114, label: 'Gate A' },
  h2: { x: 304, y: 150, label: 'Gate B' },
  h3: { x: 92, y: 218, label: 'Gate C' },
  h4: { x: 304, y: 218, label: 'Gate D' },
  pg1: { x: 110, y: 70, label: 'PG lane' }
}

function CampusMap({ hostel, progress }: { hostel: string; progress: number }) {
  const path = useRef<SVGPathElement>(null)
  const route = ROUTES[hostel] ?? ROUTES.h4
  const gate = GATES[hostel] ?? GATES.h4
  const [at, setAt] = useState({ x: 352, y: 46, len: 1 })
  useEffect(() => {
    const p = path.current
    if (!p) return
    const len = p.getTotalLength()
    const pt = p.getPointAtLength(len * progress)
    setAt({ x: pt.x, y: pt.y, len })
  }, [progress, route])

  const road = 'stroke-[#ffffff] dark:stroke-[#34363f]'
  const block = 'fill-[#e2dcd4] dark:fill-[#2a2c34]'
  return (
    <svg viewBox='0 0 392 300' className='block h-[300px] w-full bg-[#eef0e8] dark:bg-[#1b1d22]' role='img' aria-label='Campus map with your rider'>
      {/* grounds */}
      <rect x='20' y='132' width='186' height='70' rx='14' className='fill-[#cfe5c4] dark:fill-[#22331f]' />
      <ellipse cx='113' cy='167' rx='58' ry='24' className='fill-none stroke-[#b5d4a6] dark:stroke-[#2f4a2a]' strokeWidth='5' />
      <rect x='246' y='58' width='130' height='44' rx='10' className='fill-[#cfe5c4] dark:fill-[#22331f]' />
      {[258, 284, 310, 336, 362].map(x => (
        <circle key={x} cx={x} cy='80' r='9' className='fill-[#a9cf98] dark:fill-[#2f4a2a]' />
      ))}
      {/* roads */}
      <g fill='none' strokeWidth='17' strokeLinecap='round' className={road}>
        <path d='M -10 46 H 402' strokeWidth='22' />
        <path d='M 226 46 V 310' />
        <path d='M 30 114 H 372' />
        <path d='M 30 218 H 372' />
        <path d='M 304 114 V 218' />
        <path d='M 110 46 V 76' strokeWidth='12' />
      </g>
      {/* buildings */}
      <g className={block}>
        <rect x='34' y='76' width='64' height='24' rx='6' />
        <rect x='128' y='62' width='74' height='38' rx='8' />
        <rect x='322' y='128' width='52' height='30' rx='6' />
        <rect x='240' y='130' width='48' height='72' rx='8' />
        <rect x='34' y='232' width='72' height='34' rx='6' />
        <rect x='128' y='232' width='82' height='44' rx='8' />
        <rect x='322' y='180' width='52' height='26' rx='6' />
        <rect x='244' y='232' width='118' height='34' rx='8' />
        <rect x='20' y='8' width='76' height='22' rx='6' />
        <rect x='128' y='6' width='98' height='24' rx='6' />
      </g>
      <g className='fill-[#7d776e] dark:fill-[#9a9ca6]' fontSize='9.5' fontWeight='700' textAnchor='middle'>
        <text x='165' y='85'>Library</text>
        <text x='113' y='171'>Sports ground</text>
        <text x='264' y='170'>Mess</text>
        <text x='169' y='258'>Academic block</text>
        <text x='66' y='92'>Hostel 1</text>
        <text x='348' y='146'>Hostel 2</text>
        <text x='70' y='253'>Hostel 3</text>
        <text x='303' y='253'>Hostel 4</text>
        <text x='58' y='23'>PGs</text>
        <text x='290' y='33' className='fill-[#a09a90] dark:fill-[#6c6e78]'>Campus Road</text>
      </g>
      {/* route */}
      <path d={route} fill='none' stroke='#02060c' strokeOpacity='0.16' strokeWidth='6' strokeLinecap='round' strokeLinejoin='round' />
      <path
        ref={path}
        d={route}
        fill='none'
        stroke='#ff5200'
        strokeWidth='5'
        strokeLinecap='round'
        strokeLinejoin='round'
        strokeDasharray={at.len}
        strokeDashoffset={at.len * progress * -1}
        style={{ transition: 'stroke-dashoffset 0.25s linear' }}
      />
      <Pin x={352} y={46} label='' icon='store' />
      <Pin x={gate.x} y={gate.y} label={gate.label} icon='home' />
      <g style={{ transform: `translate(${at.x}px, ${at.y}px)`, transition: 'transform 0.25s linear' }}>
        <circle r='19' fill='#ff5200' fillOpacity='0.2' />
        <circle r='14' fill='#ff5200' stroke='#fff' strokeWidth='2.5' />
        <Bike x={-8} y={-8} width={16} height={16} color='#fff' strokeWidth={2.4} />
      </g>
    </svg>
  )
}

function Pin({ x, y, label, icon }: { x: number; y: number; label: string; icon: 'store' | 'home' }) {
  const Icon = icon === 'store' ? Store : Home
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r='13' fill='#1e1f24' stroke='#fff' strokeWidth='2.5' />
      <Icon x={-6.5} y={-6.5} width={13} height={13} color='#fff' strokeWidth={2.6} />
      {label && (
        <g transform='translate(0 25)'>
          <rect x='-25' y='-9' width='50' height='17' rx='8.5' fill='#1e1f24' />
          <text textAnchor='middle' y='3.5' fontSize='10' fontWeight='800' fill='#fff'>
            {label}
          </text>
        </g>
      )}
    </g>
  )
}
