'use client'

// Pieces shared by Meal Leave and Full Tiffin.

import { useState } from 'react'

import { Check, Loader2, Wallet } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { MealRow } from '@/components/app/meal-row'
import { SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { api, invalidate } from '@/lib/api'
import { rupees } from '@/lib/format'

/** What a booking does for the League: the weeks it completes, the Run days it covers, the badge it reaches. */
export function LeagueEffect({ effect }: { effect: { weeks_completed: number; run_days: number; badge_reached: string | null } }) {
  const rows = [
    effect.weeks_completed > 0 && { art: 'flame', text: `Completes ${effect.weeks_completed} streak week${effect.weeks_completed > 1 ? 's' : ''}` },
    effect.run_days > 0 && { art: 'trophy', text: `Adds ${effect.run_days} day${effect.run_days > 1 ? 's' : ''} towards your Daily Run` },
    effect.badge_reached && { art: `medal-${effect.badge_reached.toLowerCase()}`, text: `Takes you to the ${effect.badge_reached} badge` }
  ].filter(Boolean) as { art: string; text: string }[]
  if (!rows.length) return null
  return (
    <ul className='bg-accent text-accent-foreground space-y-0.5 rounded-2xl px-3 py-2 text-left text-[13.5px] font-bold'>
      {rows.map(r => (
        <li key={r.text} className='flex items-center gap-2.5'>
          <Art name={r.art} size={34} /> {r.text}
        </li>
      ))}
    </ul>
  )
}

/** Shown in place of the booking button when the wallet is short: one tap adds the missing amount. */
export function TopUp({ short, onDone }: { short: number; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const amount = Math.ceil(short / 10) * 10
  const add = async () => {
    setBusy(true)
    try {
      await api('/wallet/topup', { method: 'POST', json: { amount } })
      toast.success(`Added ${rupees(amount)} (simulated payment)`)
      invalidate()
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button variant='brand' data-tour='top-up' className='h-12 w-full rounded-2xl text-base font-bold' disabled={busy} onClick={add}>
      {busy ? <Loader2 className='animate-spin' /> : <Wallet />} Add {rupees(amount)} to your wallet
    </Button>
  )
}

/** Meals still ahead, plus deliveries waiting for a rating. */
export function BookedMeals({ data }: { data: any }) {
  const [all, setAll] = useState(false)
  if (!data) return null
  const { ahead, to_rate: toRate, plans, now } = data
  if (!ahead.length && !toRate.length) return null
  const shown = all ? ahead : ahead.slice(0, 3)
  const firstOpen = shown.find((m: any) => m.status === 'scheduled')?.id
  return (
    <section>
      <SectionTitle
        action={
          ahead.length > 3 && (
            <button type='button' onClick={() => setAll(x => !x)} className='text-primary text-sm font-semibold'>
              {all ? 'Show less' : `Show all ${ahead.length}`}
            </button>
          )
        }
      >
        Your booked meals
      </SectionTitle>
      {plans.map((p: any) => (
        <div key={p.id} data-tour='plan-card' className='promo-rings relative mb-3 overflow-hidden rounded-[1.25rem] bg-[#1e1f24] p-4 text-white'>
          <p className='flex items-baseline justify-between gap-3'>
            <span className='text-[17px] font-extrabold tracking-tight'>{p.restaurant_name}</span>
            <span className='tabular text-[20px] font-extrabold'>{rupees(p.pay_rs)}</span>
          </p>
          <p className='text-[13px] text-white/80'>
            {p.period === 'week' ? 'Weekly' : 'Monthly'} plan, {p.kept} of {p.meals} meals at {rupees(p.rate_rs)} each
          </p>
          {p.skipped > 0 && (
            <p className='mt-2 text-[13px] font-bold text-[#7fe0b4]'>
              {p.skipped} skipped in time: {rupees(p.skipped * p.rate_rs)} not charged
            </p>
          )}
        </div>
      ))}
      <div className='space-y-2'>
        {toRate.map((m: any) => (
          <MealRow key={m.id} meal={m} now={now} />
        ))}
        {shown.map((m: any) => (
          <MealRow key={m.id} meal={m} now={now} tour={m.id === firstOpen ? 'skip' : undefined} />
        ))}
      </div>
    </section>
  )
}

export function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className='mb-2.5 flex items-center gap-2.5'>
        <span className='bg-primary grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white'>{n}</span>
        <h2 className='text-[17px] font-extrabold tracking-tight'>{title}</h2>
        {hint && <span className='text-muted-foreground ml-auto text-xs'>{hint}</span>}
      </div>
      {children}
    </section>
  )
}

export function DoneMark() {
  return (
    <span className='pop-in relative mx-auto'>
      <Art name='tiffin' size={128} eager />
      <span className='bg-success ring-popover absolute right-0 bottom-2 grid size-10 place-items-center rounded-full text-white ring-4'>
        <Check className='size-5' strokeWidth={3.5} />
      </span>
    </span>
  )
}
