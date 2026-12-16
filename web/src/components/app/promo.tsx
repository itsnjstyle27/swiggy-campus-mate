'use client'

// The pieces that put Mess Shield and Attendance inside Swiggy's own surfaces: the "busy" notice,
// the streak nudge on Food, the campus banners on Home, and the badge-reward strips on Instamart and Dineout.

import { useEffect, useState, type ReactNode } from 'react'

import Link from 'next/link'

import { ArrowRight, Check, CloudOff, Flame, Gift, ShieldCheck, Sparkles, X } from 'lucide-react'

import { BADGE_STYLE, BadgeIcon } from '@/components/app/attendance-bits'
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
    window.addEventListener('ms:source', on)
    return () => window.removeEventListener('ms:source', on)
  }, [])
  if (!state || hidden) return null
  return (
    <div role='status' className='bg-warning/12 border-warning/30 flex items-start gap-2 border-b px-4 py-2 text-[12.5px] leading-snug'>
      <CloudOff className='text-warning mt-0.5 size-4 shrink-0' />
      <p className='flex-1'>
        {state.source === 'saved' ? (
          <>
            <b>Swiggy is busy.</b> Showing results saved {ago(state.savedAt)}. Prices are checked again before anything is charged.
          </>
        ) : (
          <>
            <b>Swiggy is busy.</b> Showing sample restaurants for a few minutes. Everything still works as a demo.
          </>
        )}
      </p>
      <button type='button' onClick={() => setHidden(true)} aria-label='Hide notice' className='hover:bg-warning/20 -m-1 rounded p-1'>
        <X className='size-3.5' />
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ small marks */

export function NewTag({ className, children = 'NEW' }: { className?: string; children?: ReactNode }) {
  return (
    <span className={cn('bg-primary text-primary-foreground rounded-md px-1.5 py-px text-[10px] font-extrabold tracking-wide', className)}>
      {children}
    </span>
  )
}

/** "Counts" tag on dishes that would count toward Attendance on their own. */
export function CountsTag() {
  return (
    <span className='text-success bg-success/10 inline-flex items-center gap-0.5 rounded-md px-1.5 py-px text-[10.5px] font-bold'>
      <Flame className='size-3' /> Counts for streak
    </span>
  )
}

function MiniDots({ orders, target, light }: { orders: number; target: number; light?: boolean }) {
  return (
    <span className='flex gap-1' aria-hidden>
      {Array.from({ length: target }).map((_, i) => (
        <span
          key={i}
          className={cn(
            'grid size-5 place-items-center rounded-full border-[1.5px]',
            i < orders
              ? light
                ? 'border-white bg-white text-primary'
                : 'border-success bg-success text-white'
              : light
                ? 'border-white/60 border-dashed'
                : 'border-border border-dashed'
          )}
        >
          {i < orders && <Check className='size-3' strokeWidth={3.2} />}
        </span>
      ))}
    </span>
  )
}

/* ------------------------------------------------------------------ Food: streak nudge */

/** One line above Food results: where this week stands and what the next order does for it. */
export function StreakNudge({ a }: { a: any }) {
  if (!a?.enrolled) return null
  const needed = a.this_week.needed
  return (
    <Link
      href='/app/attendance'
      className={cn(
        'flex items-center gap-3 rounded-2xl border px-3.5 py-2.5',
        needed === 0 ? 'border-success/30 bg-success/8' : 'border-primary/25 bg-accent'
      )}
    >
      <Flame className={cn('size-5 shrink-0', needed === 0 ? 'text-success' : 'text-primary')} />
      <span className='min-w-0 flex-1 text-[13px] leading-snug'>
        {needed === 0 ? (
          <>
            <b>This week counts.</b> Your {a.streak}-week streak is safe.
          </>
        ) : (
          <>
            <b>
              {needed} more ₹149+ order{needed > 1 ? 's' : ''}
            </b>{' '}
            {a.streak > 0 ? `keeps your ${a.streak}-week streak` : 'starts your streak'}
            {a.next_badge ? ` · ${a.next_badge.weeks_to_go} wk to ${a.next_badge.name}` : ''}
          </>
        )}
      </span>
      <MiniDots orders={a.this_week.orders} target={a.target} />
    </Link>
  )
}

/* ------------------------------------------------------------------ Home: campus banners */

export function PromoCard({
  href,
  tone = 'brand',
  eyebrow,
  title,
  body,
  cta,
  art
}: {
  href: string
  tone?: 'brand' | 'dark' | 'green'
  eyebrow: ReactNode
  title: ReactNode
  body?: ReactNode
  cta: string
  art?: ReactNode
}) {
  const tones = {
    brand: 'bg-primary text-white',
    dark: 'bg-[#1e1f24] text-white',
    green: 'bg-[#0f7a52] text-white'
  }
  return (
    <Link
      href={href}
      className={cn(
        'promo-rings relative flex min-h-[156px] w-[86%] shrink-0 snap-start flex-col overflow-hidden rounded-3xl p-4 shadow-sm transition-transform active:scale-[0.98] sm:w-[340px]',
        tones[tone]
      )}
    >
      <p className='flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-white/85'>{eyebrow}</p>
      <p className='mt-1.5 max-w-[78%] text-[19px] leading-tight font-extrabold tracking-tight'>{title}</p>
      {body && <div className='mt-1.5 max-w-[80%] text-[12.5px] leading-snug text-white/85'>{body}</div>}
      <span className='mt-auto inline-flex w-fit items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-extrabold text-[#1e1f24]'>
        {cta} <ArrowRight className='size-3.5' />
      </span>
      {art && <span className='pointer-events-none absolute right-3 bottom-3 text-white/90'>{art}</span>}
    </Link>
  )
}

export function StreakBanner({ a }: { a: any }) {
  const needed = a.this_week.needed
  return (
    <PromoCard
      href={needed === 0 ? '/app/attendance' : '/app/order'}
      eyebrow={
        <>
          <Flame className='size-3.5' /> SWIGGY ATTENDANCE
        </>
      }
      title={needed === 0 ? 'Present this week!' : `${needed} order${needed > 1 ? 's' : ''} to keep your streak`}
      body={
        <span className='flex items-center gap-2'>
          <MiniDots orders={a.this_week.orders} target={a.target} light />
          <span>{a.streak} week streak</span>
        </span>
      }
      cta={needed === 0 ? 'See register' : 'Order ₹149+'}
      art={a.badge ? <BadgeIcon badge={a.badge.key} size='lg' /> : <Flame className='size-14 opacity-90' strokeWidth={1.6} />}
    />
  )
}

export function ShieldBanner({ flagged, booked }: { flagged: number; booked: number }) {
  return (
    <PromoCard
      href='/app/mess-shield'
      tone='dark'
      eyebrow={
        <>
          <ShieldCheck className='size-3.5' /> MESS SHIELD
        </>
      }
      title={
        booked > 0
          ? `${booked} meal${booked > 1 ? 's' : ''} coming to your gate`
          : flagged > 0
            ? `${flagged} mess meal${flagged > 1 ? 's' : ''} you'll probably skip`
            : 'Skip a bad mess meal, not dinner'
      }
      body='₹99–149 dishes from partners within 3 km, dropped at your hostel gate at 1, 8 or 10 pm.'
      cta={flagged > 0 && booked === 0 ? 'Swap them' : 'Plan the week'}
      art={<ShieldCheck className='size-14 opacity-90' strokeWidth={1.6} />}
    />
  )
}

export function BadgeBanner({ a }: { a: any }) {
  const nb = a.next_badge
  if (!nb) return null
  return (
    <PromoCard
      href='/app/attendance'
      tone='green'
      eyebrow={
        <>
          <Sparkles className='size-3.5' /> BADGE PERKS
        </>
      }
      title={`${nb.weeks_to_go} week${nb.weeks_to_go > 1 ? 's' : ''} to ${nb.name}`}
      body={`${nb.perk_pct}% off every Mess Shield meal + ${nb.bonus}.`}
      cta='See all badges'
      art={nb.key ? <BadgeIcon badge={nb.key} size='lg' /> : <Gift className='size-14 opacity-90' strokeWidth={1.6} />}
    />
  )
}

/* ------------------------------------------------------------------ Instamart / Dineout: badge rewards */

/** The reward a badge earns on this channel: the code if earned, otherwise how far away it is. */
export function RewardStrip({ a, channel }: { a: any; channel: 'instamart' | 'dineout' }) {
  if (!a?.enrolled) return null
  const earned = (a.rewards ?? []).filter((r: any) => r.channel === channel)
  const latest = earned[earned.length - 1]
  const where = channel === 'instamart' ? 'Bronze: ₹50 Instamart coupon' : 'Silver and Gold: ₹100–150 Dineout cash'
  return (
    <Link href='/app/attendance' className='bg-card flex items-center gap-3 rounded-2xl border p-3 shadow-xs'>
      {latest ? <BadgeIcon badge={latest.badge} /> : <span className='bg-accent text-primary grid size-10 shrink-0 place-items-center rounded-full'><Gift className='size-5' /></span>}
      <span className='min-w-0 flex-1'>
        <span className='flex items-center gap-1.5 text-[13px] font-bold'>
          {latest ? `${latest.label} ready` : 'Earn this with your Swiggy streak'}
          <NewTag>CAMPUS</NewTag>
        </span>
        <span className='text-muted-foreground line-clamp-2 block text-xs'>
          {latest ? (
            <>
              Code <b className='text-foreground font-mono'>{latest.code}</b> · from your {BADGE_STYLE[latest.badge]?.label} badge
            </>
          ) : (
            `${where} · you're on a ${a.streak}-week streak`
          )}
        </span>
      </span>
      <ArrowRight className='text-muted-foreground size-4' />
    </Link>
  )
}
