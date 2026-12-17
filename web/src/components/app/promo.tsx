'use client'

// The pieces that put the League inside Swiggy's own screens: the "busy" notice, the line above Food,
// and the badge-reward strips on Instamart and Dineout.

import { useEffect, useState, type ReactNode } from 'react'

import Link from 'next/link'

import { ChevronRight, CloudOff, X } from 'lucide-react'

import { Art } from '@/components/app/art'
import { nextOrderWins, WeekDots } from '@/components/app/league-bits'
import { rupees } from '@/lib/format'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ Swiggy busy notice */

function ago(savedAt: number | null) {
  if (!savedAt) return 'earlier'
  const mins = Math.max(1, Math.round((Date.now() / 1000 - savedAt) / 60))
  if (mins < 60) return `${mins} min ago`
  const h = Math.round(mins / 60)
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`
}

/** Shown under the header while Swiggy rate-limits us: what you're seeing, in plain words. Hides when live data returns. */
export function SourceBanner() {
  const [state, setState] = useState<{ source: string; savedAt: number | null } | null>(null)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail
      setState(d.source === 'swiggy' ? null : d)
      if (d.source === 'swiggy') setHidden(false)
    }
    window.addEventListener('league:source', on)
    return () => window.removeEventListener('league:source', on)
  }, [])
  if (!state || hidden) return null
  return (
    <div role='status' className='bg-warning/12 border-warning/30 flex items-start gap-2 border-b px-4 py-2 text-[12.5px] leading-snug'>
      <CloudOff className='text-warning mt-0.5 size-4 shrink-0' />
      <p className='flex-1'>
        <b>Swiggy is busy.</b>{' '}
        {state.source === 'saved'
          ? `Showing results saved ${ago(state.savedAt)}. Prices are checked again before anything is charged.`
          : 'Showing sample restaurants for a few minutes. Everything still works as a demo.'}
      </p>
      <button type='button' onClick={() => setHidden(true)} aria-label='Hide notice' className='hover:bg-warning/20 -m-1 rounded p-1'>
        <X className='size-3.5' />
      </button>
    </div>
  )
}

export function NewTag({ className, children = 'NEW' }: { className?: string; children?: ReactNode }) {
  return <span className={cn('bg-primary text-primary-foreground rounded-md px-1.5 py-px text-[10px] font-extrabold', className)}>{children}</span>
}

/* ------------------------------------------------------------------ Food: what the next order does */

/** One line above Food: where this week stands and what the next order unlocks. */
export function NextOrderNudge({ a }: { a: any }) {
  if (!a?.enrolled) return null
  const wins = nextOrderWins(a)
  const needed = a.this_week.needed
  return (
    <Link href='/app/attendance' className='tile flex items-center gap-3 p-2.5 pr-3'>
      <Art name={wins[0]?.art ?? 'flame'} size={44} />
      <span className='min-w-0 flex-1 text-[13px] leading-snug'>
        {wins.length > 0 ? (
          <>
            <b>Your next order unlocks {wins.length > 1 ? `${wins.length} rewards` : 'a reward'}.</b>
            <span className='text-muted-foreground block truncate'>{wins.map(w => w.title).join(', ')}</span>
          </>
        ) : needed === 0 ? (
          <>
            <b>Week {a.streak} is safe.</b>
            <span className='text-muted-foreground block'>{a.run.ordered_today ? `Run day ${a.run.days} is done too.` : 'Order today to keep your Daily Run going.'}</span>
          </>
        ) : (
          <>
            <b>
              {needed} order{needed > 1 ? 's' : ''} to go this week.
            </b>
            <span className='text-muted-foreground block'>{a.coupon.next_rs > 0 ? `Week ${a.coupon.next_week} earns a ${rupees(a.coupon.next_rs)} coupon.` : 'That starts your streak.'}</span>
          </>
        )}
      </span>
      <WeekDots orders={a.this_week.orders} target={a.target} small />
    </Link>
  )
}

/* ------------------------------------------------------------------ Instamart and Dineout: badge rewards */

/** The reward a badge earns on this channel: the code if earned, otherwise how far away it is. */
export function RewardStrip({ a, channel }: { a: any; channel: 'instamart' | 'dineout' }) {
  if (!a?.enrolled) return null
  const ready = (a.rewards ?? []).find((r: any) => r.channel === channel && !r.used)
  const target = a.badges.find((b: any) => !b.held && (channel === 'dineout' ? b.key === 'gold' : b.key !== 'gold'))
  if (!ready && !target) return null
  const togo = target ? target.orders - a.streak_orders : 0
  return (
    <Link href={ready ? '/app/rewards' : '/app/attendance#badges'} className='tile flex items-center gap-3 p-2.5 pr-3'>
      <Art name={`medal-${ready ? ready.badge : target.key}`} size={48} className={cn(!ready && 'opacity-60')} />
      <span className='min-w-0 flex-1'>
        <span className='block text-[14px] leading-tight font-extrabold'>{ready ? `${ready.label} ready` : `${target.bonus} at ${target.name}`}</span>
        <span className='text-muted-foreground mt-0.5 block text-xs'>
          {ready ? (
            <>
              Code <b className='text-foreground font-mono'>{ready.code}</b>, from your {ready.title}
            </>
          ) : (
            `${togo} more order${togo === 1 ? '' : 's'} in this streak`
          )}
        </span>
      </span>
      <ChevronRight className='text-muted-foreground size-4' />
    </Link>
  )
}
