'use client'

// The League's visual vocabulary: medals, the two weekly slots, the Run calendar and the moment a reward lands.

import { useEffect, useState, type ReactNode } from 'react'

import { Check } from 'lucide-react'

import { Art } from '@/components/app/art'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, invalidate } from '@/lib/api'
import { rewardArt } from '@/lib/art'
import { cap, rupees } from '@/lib/format'
import { cn } from '@/lib/utils'

const MEDAL = { sm: 30, md: 48, lg: 72, xl: 128 }

export function BadgeIcon({ badge, size = 'md', dim = false, className }: { badge: string; size?: keyof typeof MEDAL; dim?: boolean; className?: string }) {
  return <Art name={`medal-${badge}`} size={MEDAL[size]} className={cn(dim && 'opacity-40 grayscale', className)} />
}

/** Two slots for the weekly target, filled as orders count. `light` is for use on orange. */
export function WeekDots({ orders, target, light = false, small = false }: { orders: number; target: number; light?: boolean; small?: boolean }) {
  return (
    <span className='flex items-center gap-1.5' role='img' aria-label={`${orders} of ${target} orders this week`}>
      {Array.from({ length: target }).map((_, i) => (
        <span
          key={i}
          className={cn(
            'grid place-items-center rounded-full border-2 transition-colors',
            small ? 'size-5' : 'size-9',
            i < orders
              ? light
                ? 'text-primary border-white bg-white'
                : 'border-success bg-success text-success-foreground'
              : light
                ? 'border-dashed border-white/70'
                : 'border-foreground/25 border-dashed'
          )}
        >
          {i < orders && <Check className={small ? 'size-3' : 'size-5'} strokeWidth={3} />}
        </span>
      ))}
      {orders > target && <span className={cn('text-xs font-bold', light ? 'text-white' : 'text-success')}>+{orders - target}</span>}
    </span>
  )
}

export type Win = { key: string; art: string; title: string; reward: string; short: string }

const runArt = (days: number) => (days >= 30 ? 'gift' : days >= 20 ? 'bag' : 'trophy')

/** What the student's very next order unlocks. The same order can complete a week, a badge and a Run bonus. */
export function nextOrderWins(a: any): Win[] {
  if (!a?.enrolled) return []
  const wins: Win[] = []
  if (!a.at_risk && a.this_week.needed === 1 && a.coupon.next_rs > 0)
    wins.push({ key: 'streak', art: 'flame', title: `Streak week ${a.coupon.next_week}`, reward: `${rupees(a.coupon.next_rs)} coupon`, short: rupees(a.coupon.next_rs) })
  if (!a.at_risk && a.next_badge?.orders_to_go === 1)
    wins.push({ key: 'badge', art: `medal-${a.next_badge.key}`, title: `${a.next_badge.name} badge`, reward: `${a.next_badge.bonus} and ${a.next_badge.tiffin_pct}% off Tiffin`, short: a.next_badge.name })
  if (!a.run.ordered_today && a.run.days_to_next === 1)
    wins.push({ key: 'run', art: runArt(a.run.next_bonus.days), title: `Daily Run, day ${a.run.next_bonus.days}`, reward: cap(a.run.next_bonus.label), short: `Day ${a.run.next_bonus.days}` })
  return wins
}

export function WinRow({ art, title, reward, right }: { art: string; title: string; reward: ReactNode; right?: ReactNode }) {
  return (
    <div className='flex items-center gap-3 text-left'>
      <Art name={art} size={42} />
      <div className='min-w-0 flex-1'>
        <p className='text-[14px] leading-tight font-bold'>{title}</p>
        <p className='text-muted-foreground mt-0.5 text-xs'>{reward}</p>
      </div>
      {right}
    </div>
  )
}

/** The rewards an action just earned, arriving one after the other. */
export function EarnedList({ rewards }: { rewards: any[] }) {
  return (
    <ul className='space-y-1'>
      {rewards.map((r, i) => (
        <li key={r.id} className='rise-in' style={{ animationDelay: `${0.35 + i * 0.22}s` }}>
          <WinRow art={rewardArt(r)} title={r.title} reward={r.label} right={<span className='tabular text-success text-[17px] font-extrabold'>{rupees(r.value_rs)}</span>} />
        </li>
      ))}
    </ul>
  )
}

const PAPER = ['#ff5200', '#ffb35c', '#1ba672', '#ffffff', '#f4c430', '#ff8a50']

/** A single burst of paper from the top of the screen. Skipped by the reduced-motion rule in globals.css. */
export function Confetti({ pieces = 44 }: { pieces?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: pieces }, (_, i) => ({
      left: Math.random() * 100,
      dx: `${(Math.random() - 0.5) * 150}px`,
      spin: `${(Math.random() - 0.5) * 1400}deg`,
      delay: `${Math.random() * 0.5}s`,
      time: `${1.9 + Math.random() * 1.5}s`,
      w: 5 + Math.random() * 5,
      h: 8 + Math.random() * 8,
      color: PAPER[i % PAPER.length]
    }))
  )
  return (
    <span aria-hidden className='pointer-events-none absolute inset-0 overflow-hidden'>
      {bits.map((b, i) => (
        <span
          key={i}
          className='absolute -top-4 rounded-[2px]'
          style={{ left: `${b.left}%`, width: b.w, height: b.h, background: b.color, animation: `confetti ${b.time} ${b.delay} cubic-bezier(.3,.2,.6,1) both`, '--dx': b.dx, '--spin': b.spin } as React.CSSProperties}
        />
      ))}
    </span>
  )
}

export const markRewardsSeen = () => api('/league/rewards/seen', { method: 'POST' })

/** Shown once for rewards that arrived while the student was away (a Tiffin delivery, a closed week). */
export function RewardMoment({ rewards }: { rewards: any[] | undefined }) {
  const fresh = (rewards ?? []).filter(r => !r.seen)
  const [open, setOpen] = useState(false)
  const newest = fresh[0]?.id

  useEffect(() => {
    if (newest) setOpen(true)
  }, [newest])

  if (!newest) return null
  const badge = fresh.find(r => r.kind === 'badge')
  const total = fresh.reduce((s, r) => s + r.value_rs, 0)
  const close = async () => {
    setOpen(false)
    try {
      await markRewardsSeen()
    } finally {
      invalidate()
    }
  }
  return (
    <Dialog open={open} onOpenChange={o => (o ? setOpen(true) : close())}>
      <DialogContent className='max-w-sm overflow-hidden text-center'>
        <Confetti pieces={30} />
        <Art name={badge ? `medal-${badge.badge}` : rewardArt(fresh[0])} size={128} className='pop-in mx-auto' eager />
        <DialogHeader className='items-center'>
          <DialogTitle className='text-center text-2xl font-extrabold'>{badge ? `${cap(badge.badge)} unlocked` : `You earned ${rupees(total)}`}</DialogTitle>
          <DialogDescription className='text-center'>
            {badge ? 'Every badge makes Tiffin cheaper for as long as you hold it.' : 'It is in your rewards, ready to use.'}
          </DialogDescription>
        </DialogHeader>
        <EarnedList rewards={fresh.slice(0, 4)} />
        <Button variant='brand' size='lg' className='relative h-12 w-full rounded-2xl text-base font-bold' data-tour='reward-ok' onClick={close}>
          Add to my rewards
        </Button>
      </DialogContent>
    </Dialog>
  )
}
