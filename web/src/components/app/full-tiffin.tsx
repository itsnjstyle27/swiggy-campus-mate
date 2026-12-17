'use client'

// Full Tiffin: pick a partner, a menu and a delivery time for every meal of the week, at one clear price.

import { useEffect, useMemo, useState } from 'react'

import { CalendarPlus, ChevronRight, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { Art, DishTile } from '@/components/app/art'
import { Stars } from '@/components/app/food-bits'
import { Rated, SlotPicker, VegMark } from '@/components/app/meal-row'
import { Dock } from '@/components/app/phone'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { DoneMark, LeagueEffect, Step, TopUp } from '@/components/app/tiffin-bits'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { api, invalidate } from '@/lib/api'
import { dishArt, restaurantArt } from '@/lib/art'
import { cap, dayDate, dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const ALL = [0, 1, 2, 3, 4, 5, 6]
type Meal = 'lunch' | 'dinner'

export function FullTiffin({ hasPlan }: { hasPlan: boolean }) {
  const offer = useApi<any>('/tiffin/full/partners')
  const [rid, setRid] = useState<string | null>(null)
  const [days, setDays] = useState<Record<Meal, number[]>>({ lunch: ALL, dinner: ALL })
  const [slots, setSlots] = useState<Record<Meal, string>>({ lunch: 'lunch_1pm', dinner: 'dinner_8pm' })
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [menu, setMenu] = useState<Record<string, string>>({})
  const [quote, setQuote] = useState<any>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [dishFor, setDishFor] = useState<any>(null)
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<any>(null)
  const [tick, setTick] = useState(0)
  const [again, setAgain] = useState(false)

  const partner = offer.data?.partners.find((p: any) => p.id === rid) ?? offer.data?.partners[0]
  const request = useMemo(
    () =>
      partner && {
        restaurant_id: partner.id, period, lunch_days: days.lunch, dinner_days: days.dinner,
        lunch_slot: slots.lunch, dinner_slot: slots.dinner, menu
      },
    [partner, period, days, slots, menu]
  )

  const closed = hasPlan && !again

  // The price follows every choice. `tick` refetches after a top-up.
  useEffect(() => {
    if (!request || closed) return
    let live = true
    const t = setTimeout(() => {
      api<any>('/tiffin/full/quote', { method: 'POST', json: request })
        .then(q => live && (setQuote(q), setQuoteError(null)))
        .catch(e => live && (setQuote(null), setQuoteError(e.message)))
    }, 150)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [request, tick, closed])

  if (offer.error) return <ErrorBlock message={offer.error.message} onRetry={offer.reload} />
  if (!offer.data) return <LoadingBlock rows={4} />
  if (!partner) return <ErrorBlock message='No partner near you fits your diet yet. Try changing your dislikes in Profile.' />

  const choosePartner = (id: string) => {
    setRid(id)
    setMenu({})
  }
  const toggleDay = (meal: Meal, d: number) => setDays(s => ({ ...s, [meal]: s[meal].includes(d) ? s[meal].filter(x => x !== d) : [...s[meal], d].sort() }))

  const book = async () => {
    setBusy(true)
    try {
      const res = await api<any>('/tiffin/full/book', { method: 'POST', json: request })
      setReview(false)
      setAgain(false)
      setDone(res)
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const doneDialog = (
    <Dialog open={!!done} onOpenChange={o => !o && setDone(null)}>
      {done && (
        <DialogContent className='max-w-sm'>
          <DoneMark />
          <DialogHeader>
            <DialogTitle className='text-center text-xl font-extrabold'>
              {done.booked} meal{done.booked > 1 ? 's' : ''} planned
            </DialogTitle>
            <DialogDescription className='text-center'>
              {done.quote.restaurant_name}, from {dayDate(done.quote.starts)}. Change a dish, a time or skip any meal until 9 pm the night before.
            </DialogDescription>
          </DialogHeader>
          <LeagueEffect effect={done.quote.league} />
          <Button variant='brand' data-tour='plan-done' className='h-12 w-full rounded-2xl text-base font-bold' onClick={() => setDone(null)}>
            See my meals
          </Button>
        </DialogContent>
      )}
    </Dialog>
  )

  if (closed)
    return (
      <>
        <Button variant='outline' className='h-12 w-full rounded-2xl' onClick={() => setAgain(true)}>
          <CalendarPlus /> Plan more meals
        </Button>
        {doneDialog}
      </>
    )

  return (
    <div className='space-y-7'>
      <Step n={1} title='Choose a partner' hint='Within 3 km'>
        <div className='no-scrollbar snap-row -mx-4 flex gap-3 overflow-x-auto px-4 py-1' role='radiogroup' aria-label='Partner restaurant' data-tour='partner-row'>
          {offer.data.partners.map((p: any) => {
            const on = p.id === partner.id
            return (
              <button
                key={p.id}
                type='button'
                role='radio'
                aria-checked={on}
                onClick={() => choosePartner(p.id)}
                className={cn('tile flex w-[176px] shrink-0 snap-start flex-col p-2 text-left transition-shadow', on && 'ring-primary ring-2')}
              >
                <DishTile name={restaurantArt(p.id, `${p.cuisines.join(' ')} ${p.name}`)} size={160} className='!h-[112px] rounded-2xl' />
                <span className='mt-2 flex items-center justify-between gap-2 px-1'>
                  <span className='truncate text-[14.5px] leading-tight font-extrabold'>{p.name}</span>
                  <Stars value={p.rating} small />
                </span>
                <span className='text-muted-foreground truncate px-1 text-xs'>
                  {p.distance_km} km, {p.cuisines[0]}
                </span>
                <span className='flex items-baseline gap-1.5 px-1 pt-1.5 pb-1'>
                  <b className='tabular text-lg'>{rupees(p.rate_rs)}</b>
                  {p.rate_rs < p.list_rate_rs && <span className='text-muted-foreground tabular text-xs line-through'>{rupees(p.list_rate_rs)}</span>}
                  <span className='text-muted-foreground text-xs'>a meal</span>
                </span>
              </button>
            )
          })}
        </div>
      </Step>

      <Step n={2} title='Days and delivery time'>
        <div className='tile divide-y' data-tour='days'>
          {(['lunch', 'dinner'] as Meal[]).map(meal => (
            <div key={meal} className='p-3.5'>
              <div className='flex items-center justify-between'>
                <p className='text-[15px] font-extrabold'>{cap(meal)}</p>
                <SlotPicker meal={meal} value={slots[meal]} onChange={s => setSlots(x => ({ ...x, [meal]: s }))} />
              </div>
              <div className='mt-3 grid grid-cols-7 gap-1.5'>
                {LETTERS.map((l, d) => {
                  const on = days[meal].includes(d)
                  return (
                    <button
                      key={d}
                      type='button'
                      aria-pressed={on}
                      aria-label={`${NAMES[d]} ${meal}`}
                      onClick={() => toggleDay(meal, d)}
                      className={cn('h-9 rounded-xl border text-[13px] font-bold transition-colors', on ? 'border-primary bg-primary text-white' : 'text-muted-foreground hover:bg-muted')}
                    >
                      {l}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Step>

      <Step n={3} title='Your menu' hint={quote ? 'Tap a dish to change it' : undefined}>
        {quoteError ? (
          <p className='text-muted-foreground rounded-2xl border border-dashed p-4 text-sm'>{quoteError}</p>
        ) : !quote ? (
          <LoadingBlock rows={2} />
        ) : (
          <div className='no-scrollbar snap-row -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1' data-tour='plan-menu'>
            {[...new Set<string>(quote.menu.map((m: any) => m.day_name))].map(day => (
              <div key={day} className='tile w-[136px] shrink-0 snap-start p-2'>
                <p className='px-1 pb-1.5 text-[13.5px] font-extrabold'>{day}</p>
                <div className='space-y-2'>
                  {quote.menu
                    .filter((m: any) => m.day_name === day)
                    .map((m: any) => (
                      <button key={m.key} type='button' onClick={() => setDishFor(m)} aria-label={`Change ${day} ${m.meal}, ${m.item_name}`} className='block w-full text-left'>
                        <DishTile name={dishArt(m.item_id, m.item_name)} size={120} className='!h-[82px] rounded-xl' />
                        <span className='text-muted-foreground mt-1 block px-1 text-[11px] font-bold'>{cap(m.meal)}</span>
                        <span className='line-clamp-2 block min-h-[2.5em] px-1 text-[12.5px] leading-tight font-bold'>{m.item_name}</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Step>

      <Step n={4} title='Weekly or monthly'>
        <div className='grid grid-cols-2 gap-2.5' role='radiogroup' aria-label='Plan length'>
          {(['week', 'month'] as const).map(p => (
            <button
              key={p}
              type='button'
              role='radio'
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={cn('tile p-3.5 text-left transition-shadow', period === p && 'ring-primary ring-2')}
            >
              <span className='block text-sm font-bold'>{p === 'week' ? 'Weekly' : 'Monthly'}</span>
              <span className='text-muted-foreground block text-xs'>{p === 'week' ? '7 days' : '4 weeks, same menu each week'}</span>
            </button>
          ))}
        </div>
      </Step>

      {quote && (
        <Dock>
          <button type='button' data-tour='review' onClick={() => setReview(true)} className='bg-primary flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left text-white'>
            <span>
              <span className='tabular block text-lg leading-tight font-extrabold'>{rupees(quote.total_rs)}</span>
              <span className='block text-[12px] text-white/90'>
                {quote.meals} meal{quote.meals > 1 ? 's' : ''} at {rupees(quote.rate_rs)} each
              </span>
            </span>
            <span className='flex items-center text-[15px] font-extrabold'>
              Review plan <ChevronRight className='size-4' strokeWidth={3} />
            </span>
          </button>
        </Dock>
      )}

      {dishFor && (
        <Sheet open onOpenChange={o => !o && setDishFor(null)}>
          <SheetContent side='bottom'>
            <SheetHeader>
              <SheetTitle>
                {dishFor.day_name} {dishFor.meal}
              </SheetTitle>
              <SheetDescription>Every dish from {partner.name} costs the same on this plan.</SheetDescription>
            </SheetHeader>
            <div className='space-y-2 px-4 pb-6'>
              {partner.dishes.map((d: any) => (
                <button
                  key={d.id}
                  type='button'
                  onClick={() => {
                    setMenu(m => ({ ...m, [dishFor.key]: d.id }))
                    setDishFor(null)
                  }}
                  className={cn('hover:bg-muted flex w-full items-center gap-3 rounded-2xl p-1.5 pr-3 text-left', d.id === dishFor.item_id && 'ring-primary bg-accent ring-2')}
                >
                  <DishTile name={dishArt(d.id, d.name)} size={60} />
                  <span className='min-w-0 flex-1'>
                    <span className='flex items-center gap-1.5 text-[14px] leading-snug font-bold'>
                      <VegMark veg={d.is_veg} /> {d.name}
                    </span>
                    <span className='text-muted-foreground flex items-center gap-2 text-xs'>
                      <Rated value={d.rating} /> {d.bestseller && <b className='text-primary'>Bestseller</b>}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      )}

      {review && quote && (
        <Sheet open onOpenChange={o => !o && !busy && setReview(false)}>
          <SheetContent side='bottom'>
            <SheetHeader className='pb-0'>
              <Art name='tiffin' size={96} className='mx-auto' />
              <SheetTitle className='text-xl font-extrabold tracking-tight'>{quote.restaurant_name}</SheetTitle>
              <SheetDescription>
                {dayDate(quote.starts)} to {dayDate(quote.ends)}
              </SheetDescription>
            </SheetHeader>
            <div className='space-y-4 px-4 pb-6'>
              <dl className='space-y-2 text-sm'>
                <Line k={`${quote.meals} meals at ${rupees(quote.list_rate_rs)}`} v={rupees(quote.meals * quote.list_rate_rs)} />
                {quote.badge_saves_rs > 0 && <Line k={`Your badge, ${quote.badge_pct}% off`} v={`-${rupees(quote.badge_saves_rs)}`} good />}
                <div className='flex items-baseline justify-between border-t pt-2.5'>
                  <dt className='font-bold'>{period === 'week' ? 'Weekly' : 'Monthly'} price</dt>
                  <dd className='tabular text-2xl font-extrabold'>{rupees(quote.total_rs)}</dd>
                </div>
              </dl>
              <p className='text-muted-foreground text-[13px]'>
                The same {quote.meals} meals as single orders would cost about {rupees(quote.meals * quote.typical_order_rs)}, at {rupees(quote.typical_order_rs)} an order.
                {quote.already_booked > 0 ? ` ${quote.already_booked} meals you already booked are left out.` : ''}
              </p>
              <LeagueEffect effect={quote.league} />
              {quote.short_rs > 0 ? (
                <TopUp short={quote.short_rs} onDone={() => setTick(t => t + 1)} />
              ) : (
                <Button variant='brand' data-tour='start-plan' className='h-12 w-full rounded-2xl text-base font-bold' disabled={busy} onClick={book}>
                  {busy && <Loader2 className='animate-spin' />} Start this plan
                </Button>
              )}
              <p className='text-muted-foreground text-center text-[11px]'>
                {rupees(quote.wallet_rs)} in your wallet. Each meal is charged at 9 pm the night before. Skip it by then and you don’t pay. First cut-off: {dayTime(quote.first_cutoff)}.
              </p>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {doneDialog}
    </div>
  )
}

function Line({ k, v, good }: { k: string; v: string; good?: boolean }) {
  return (
    <div className='flex justify-between gap-3'>
      <dt className='text-muted-foreground'>{k}</dt>
      <dd className={cn('tabular font-semibold', good && 'text-success')}>{v}</dd>
    </div>
  )
}
