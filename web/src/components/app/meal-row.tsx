'use client'

import { useState } from 'react'

import { Bike, Clock, Loader2, Star, Undo2, UtensilsCrossed, X } from 'lucide-react'
import { toast } from 'sonner'

import { DishTile } from '@/components/app/art'
import { LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { api, invalidate } from '@/lib/api'
import { dishArt } from '@/lib/art'
import { dayTime, relative, rupees, shortDate } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: 'Booked', cls: 'bg-accent text-accent-foreground' },
  locked: { label: 'Confirmed', cls: 'bg-warning/15 text-[#8a5a00] dark:text-warning' },
  delivered: { label: 'Delivered', cls: 'bg-success/15 text-success' },
  skipped: { label: 'Skipped, not charged', cls: 'bg-muted text-muted-foreground' }
}
export const SLOTS: Record<string, { key: string; label: string }[]> = {
  lunch: [
    { key: 'lunch_1pm', label: '1 pm' },
    { key: 'lunch_2pm', label: '2 pm' }
  ],
  dinner: [
    { key: 'dinner_8pm', label: '8 pm' },
    { key: 'dinner_10pm', label: '10 pm' }
  ]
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

export function Rated({ value }: { value: number | null | undefined }) {
  if (!value) return null
  return (
    <span className='inline-flex items-center gap-0.5'>
      <Star className='fill-success text-success size-3' /> {value.toFixed(1)}
    </span>
  )
}

/** Delivery-time choice, shared by booking screens and booked meals. */
export function SlotPicker({ meal, value, onChange, disabled }: { meal: string; value: string; onChange: (s: string) => void; disabled?: boolean }) {
  return (
    <span className='inline-flex gap-1.5' role='radiogroup' aria-label={`${meal} delivery time`}>
      {SLOTS[meal].map(s => (
        <button
          key={s.key}
          type='button'
          role='radio'
          aria-checked={value === s.key}
          disabled={disabled}
          onClick={() => value !== s.key && onChange(s.key)}
          className={cn('rounded-full border px-2.5 py-1 text-xs font-semibold', value === s.key ? 'border-primary bg-accent text-primary' : 'hover:bg-muted')}
        >
          {s.label}
        </button>
      ))}
    </span>
  )
}

export function MealRow({ meal, now, tour }: { meal: any; now: string; tour?: string }) {
  const [busy, setBusy] = useState(false)
  const [swap, setSwap] = useState(false)
  const st = STATUS[meal.status]

  const send = async (path: string, json: unknown, msg: string) => {
    setBusy(true)
    try {
      await api(`/tiffin/meals/${meal.id}${path}`, { method: 'POST', json })
      toast.success(msg)
      invalidate()
      return true
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='tile p-3'>
      <div className={cn('flex items-center gap-3', meal.status === 'skipped' && 'opacity-60')}>
        <DishTile name={dishArt(meal.item_id, meal.item_name)} size={82} className={cn(meal.status === 'skipped' && 'grayscale')} />
        <div className='min-w-0 flex-1'>
          <p className='text-primary text-[12.5px] font-extrabold'>
            {meal.day_name} {shortDate(meal.date)}, {meal.slot_label.replace(':00', '')}
          </p>
          <p className='mt-0.5 flex items-start gap-1.5 text-[14.5px] leading-snug font-bold'>
            <span className='mt-0.5'>
              <VegMark veg={meal.is_veg} />
            </span>{' '}
            {meal.item_name}
          </p>
          <p className='text-muted-foreground text-xs'>
            <b className='text-foreground tabular'>{rupees(meal.price_rs)}</b> from {meal.restaurant_name}
          </p>
          {meal.instead_of.length > 0 && <p className='text-muted-foreground line-clamp-1 text-[12px]'>Instead of {meal.instead_of[0]}</p>}
          <p className='mt-1.5 flex flex-wrap items-center gap-1.5'>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', st.cls)}>{st.label}</span>
            {meal.status === 'locked' && (
              <span className='text-muted-foreground text-[11.5px] font-semibold'>At your gate {relative(meal.drop_at, now)}</span>
            )}
          </p>
        </div>
        {meal.status === 'locked' && <Bike className='text-primary mt-1 size-5' aria-hidden />}
        {meal.status === 'skipped' && meal.open && (
          <Button size='sm' variant='ghost' disabled={busy} onClick={() => send('', { action: 'unskip' }, 'Back in your plan')}>
            <Undo2 /> Undo
          </Button>
        )}
      </div>
      {meal.status === 'scheduled' && (
        <div className='mt-3 flex flex-wrap items-center gap-2 border-t pt-2.5'>
          <SlotPicker meal={meal.meal} value={meal.slot} disabled={busy} onChange={slot => send('', { action: 'slot', slot }, 'Delivery time changed')} />
          <span className='ml-auto flex gap-1'>
            <Button size='sm' variant='ghost' disabled={busy} onClick={() => setSwap(true)}>
              <UtensilsCrossed /> Change
            </Button>
            <Button
              size='sm'
              variant='ghost'
              data-tour={tour}
              disabled={busy}
              onClick={() => send('', { action: 'skip' }, `Skipped. ${rupees(meal.price_rs)} stays in your wallet.`)}
              aria-label={`Skip ${meal.day_name} ${meal.meal}`}
            >
              {busy ? <Loader2 className='animate-spin' /> : <X />} Skip
            </Button>
          </span>
          <p className='text-muted-foreground flex w-full items-center gap-1 text-[11px]'>
            <Clock className='size-3' /> Change or skip for free until {dayTime(meal.cutoff)}
          </p>
        </div>
      )}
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
                onClick={() => send('/rate', { stars: s }, 'Thanks. Ratings decide which partners stay.')}
                className='p-1'
              >
                <Star className={cn('size-5', (meal.rating ?? 0) >= s ? 'fill-success text-success' : 'text-muted-foreground')} />
              </button>
            ))}
          </div>
        </div>
      )}
      {swap && (
        <SwapSheet
          meal={meal}
          busy={busy}
          onClose={() => setSwap(false)}
          onPick={async o => {
            if (await send('', { action: 'swap', item_id: o.item_id }, `Changed to ${o.name}`)) setSwap(false)
          }}
        />
      )}
    </div>
  )
}

function SwapSheet({ meal, busy, onClose, onPick }: { meal: any; busy: boolean; onClose: () => void; onPick: (o: any) => void }) {
  const list = useApi<any>(`/tiffin/meals/${meal.id}/options`)
  return (
    <Sheet open onOpenChange={o => !o && !busy && onClose()}>
      <SheetContent side='bottom'>
        <SheetHeader>
          <SheetTitle>
            Change {meal.day_name} {meal.meal}
          </SheetTitle>
          <SheetDescription>{list.data?.same_price ? `Any dish from ${meal.restaurant_name}, same price.` : 'Other dishes that fit your budget.'}</SheetDescription>
        </SheetHeader>
        <div className='space-y-2 px-4 pb-6'>
          {list.error && <p className='text-destructive text-sm'>{list.error.message}</p>}
          {!list.data && !list.error && <LoadingBlock rows={3} />}
          {list.data?.options.length === 0 && <p className='text-muted-foreground text-sm'>No other dish fits right now.</p>}
          {list.data?.options.map((o: any) => (
            <button
              key={o.item_id}
              type='button'
              disabled={busy}
              onClick={() => onPick(o)}
              className='hover:bg-muted flex w-full items-center gap-3 rounded-2xl p-1.5 text-left disabled:opacity-60'
            >
              <DishTile name={dishArt(o.item_id, o.name)} size={60} />
              <span className='min-w-0 flex-1'>
                <span className='flex items-center gap-1.5 text-[14px] leading-snug font-bold'>
                  <VegMark veg={o.is_veg} /> {o.name}
                </span>
                <span className='text-muted-foreground flex items-center gap-1.5 text-xs'>
                  {o.restaurant_name} <Rated value={o.rating} />
                </span>
              </span>
              <span className='tabular text-sm font-bold'>{rupees(o.price_rs)}</span>
            </button>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  )
}
