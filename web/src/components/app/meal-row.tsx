'use client'

import { useState } from 'react'

import { Bike, Lock, Star, Undo2, X } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { api, invalidate } from '@/lib/api'
import { relative, rupees, time12 } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: 'Booked', cls: 'bg-accent text-accent-foreground' },
  locked: { label: 'Being prepared', cls: 'bg-warning/15 text-[#8a5a00] dark:text-warning' },
  delivered: { label: 'Delivered', cls: 'bg-success/15 text-success' },
  skipped: { label: 'Skipped · not charged', cls: 'bg-muted text-muted-foreground' }
}

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      className={cn('inline-grid size-3.5 shrink-0 place-items-center rounded-[3px] border', veg ? 'border-success' : 'border-destructive')}
      aria-label={veg ? 'Veg' : 'Non-veg'}
      title={veg ? 'Veg' : 'Non-veg'}
    >
      <span className={cn('size-1.5 rounded-full', veg ? 'bg-success' : 'bg-destructive')} />
    </span>
  )
}

export function MealRow({ meal, now }: { meal: any; now: string }) {
  const [busy, setBusy] = useState(false)
  const st = STATUS[meal.status]

  const act = async (action: 'skip' | 'unskip' | 'slot', slot?: string) => {
    setBusy(true)
    try {
      await api(`/mess-shield/meals/${meal.id}`, { method: 'POST', json: { action, slot } })
      toast.success(
        action === 'skip' ? `Skipped. ${rupees(meal.price_rs)} stays in your wallet.` : action === 'slot' ? 'Drop time changed' : 'Back in your plan'
      )
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const rate = async (stars: number) => {
    setBusy(true)
    try {
      await api(`/mess-shield/meals/${meal.id}/rate`, { method: 'POST', json: { stars } })
      toast.success('Thanks. Ratings decide which partners stay.')
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('bg-card rounded-2xl border p-3.5', meal.status === 'skipped' && 'opacity-75')}>
      <div className='flex items-start gap-3'>
        <div className='bg-muted grid w-12 shrink-0 place-items-center rounded-xl py-1.5 text-center leading-tight'>
          <span className='text-muted-foreground text-[10px] font-bold uppercase'>{meal.day_name}</span>
          <span className='text-[13px] font-extrabold'>{meal.slot_label.replace(':00', '')}</span>
        </div>
        <div className='min-w-0 flex-1'>
          <p className='flex items-center gap-1.5 text-[14px] leading-snug font-semibold'>
            <VegMark veg={meal.is_veg} /> <span className='truncate'>{meal.item_name}</span>
          </p>
          <p className='text-muted-foreground truncate text-xs'>
            <b className='text-foreground tabular'>{rupees(meal.price_rs)}</b> · {meal.restaurant_name}
          </p>
          <div className='mt-1.5 flex flex-wrap items-center gap-1.5'>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', st.cls)}>{st.label}</span>
            {meal.status === 'scheduled' && (
              <span className='text-muted-foreground text-[11px]'>Change till {time12(meal.cutoff)} ({relative(meal.cutoff, now)})</span>
            )}
            {meal.status === 'scheduled' && meal.meal === 'dinner' && (
              <button
                type='button'
                disabled={busy}
                onClick={() => act('slot', meal.slot === 'late_10pm' ? 'dinner_8pm' : 'late_10pm')}
                className='text-primary text-[11px] font-semibold underline-offset-2 hover:underline'
              >
                Move to {meal.slot === 'late_10pm' ? '8 pm' : '10 pm'}
              </button>
            )}
            {meal.status === 'locked' && (
              <span className='text-muted-foreground flex items-center gap-1 text-[11px]'>
                <Lock className='size-3' /> Gate drop {relative(meal.drop_at, now)}
              </span>
            )}
          </div>
        </div>
        {meal.status === 'scheduled' && (
          <Button size='sm' variant='ghost' disabled={busy} onClick={() => act('skip')} aria-label={`Skip ${meal.day_name} ${meal.meal}`}>
            <X /> Skip
          </Button>
        )}
        {meal.status === 'skipped' && new Date(meal.cutoff) > new Date(now) && (
          <Button size='sm' variant='ghost' disabled={busy} onClick={() => act('unskip')}>
            <Undo2 /> Undo
          </Button>
        )}
        {meal.status === 'locked' && <Bike className='text-primary mt-1 size-5' aria-hidden />}
      </div>
      {meal.status === 'delivered' && (
        <div className='mt-3 flex items-center justify-between border-t pt-2.5'>
          <span className='text-muted-foreground text-xs'>{meal.rating ? 'Your rating' : 'Rate this meal'}</span>
          <div className='flex gap-0.5' role='radiogroup' aria-label='Rating'>
            {[1, 2, 3, 4, 5].map(s => (
              <button
                key={s}
                type='button'
                role='radio'
                aria-checked={meal.rating === s}
                aria-label={`${s} star${s > 1 ? 's' : ''}`}
                disabled={busy}
                onClick={() => rate(s)}
                className='p-1'
              >
                <Star className={cn('size-5', (meal.rating ?? 0) >= s ? 'fill-success text-success' : 'text-muted-foreground')} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
