'use client'

// Meal Leave: the hostel's shared mess menu, the meals this student wants leave from, and their replacements.

import { useCallback, useEffect, useMemo, useState } from 'react'

import { Check, ChevronRight, Loader2, Pencil, PlugZap, Users } from 'lucide-react'
import { toast } from 'sonner'

import { Art, DishTile } from '@/components/app/art'
import { Rated, SlotPicker, VegMark } from '@/components/app/meal-row'
import { MenuSetup } from '@/components/app/menu-setup'
import { Dock } from '@/components/app/phone'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { DoneMark, LeagueEffect, TopUp } from '@/components/app/tiffin-bits'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { api, ApiError, invalidate } from '@/lib/api'
import { dishArt } from '@/lib/art'
import { cap, rupees, shortDate, weekLabel } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

type Which = 'this' | 'next'

export function MealLeave() {
  const [which, setWhich] = useState<Which>('this')
  const week = useApi<any>(`/tiffin/leave/week?which=${which}`)
  const [picked, setPicked] = useState<string[]>([])
  const [finding, setFinding] = useState(false)
  const [fixing, setFixing] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [done, setDone] = useState<any>(null)
  const [earlier, setEarlier] = useState(false)
  const w = week.data?.which === which ? week.data : null
  const open = useMemo(() => new Set((w?.days ?? []).flatMap((d: any) => d.meals.filter((m: any) => m.can_leave && m.open && !m.booked).map((m: any) => m.key))), [w])
  const keys = picked.filter(k => open.has(k))
  const toggle = (k: string) => setPicked(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k]))
  const suggested: string[] = w?.suggested ?? []
  // Days with nothing left to change only push the open ones down the screen.
  const closed = (w?.days ?? []).filter((d: any) => !d.meals.some((m: any) => m.can_leave && (m.open || m.booked)))
  const days = (w?.days ?? []).filter((d: any) => earlier || fixing || !closed.includes(d))

  return (
    <div className='space-y-4'>
      <Tabs
        value={which}
        onValueChange={v => {
          setWhich(v as Which)
          setPicked([])
          setFixing(false)
        }}
      >
        <TabsList className='w-full'>
          <TabsTrigger value='this'>This week</TabsTrigger>
          <TabsTrigger value='next'>Next week</TabsTrigger>
        </TabsList>
      </Tabs>

      {week.error ? (
        <ErrorBlock message={week.error.message} onRetry={week.reload} />
      ) : !w ? (
        <LoadingBlock rows={4} />
      ) : w.menu_status === 'missing' ? (
        <MenuSetup which={which} canCopy={w.can_copy_last_week} />
      ) : (
        <section>
          <SectionTitle
            action={
              <button type='button' onClick={() => setFixing(f => !f)} aria-pressed={fixing} aria-label={fixing ? 'Done fixing the menu' : 'Fix a dish on the menu'} className='text-primary flex items-center gap-1 text-sm font-semibold'>
                <Pencil className='size-3.5' /> {fixing ? 'Done' : 'Fix'}
              </button>
            }
          >
            {fixing ? 'Tap a meal to correct it' : 'Tap the meals you want leave from'}
          </SectionTitle>
          <p className='text-muted-foreground -mt-1 mb-3 flex items-center gap-1.5 rounded-lg text-[12.5px]' data-tour='menu-by'>
            <Users className='size-3.5 shrink-0' /> {w.hostel}, {weekLabel(w.week_start)}.{w.menu_by ? ` Menu added by ${w.menu_by.split(' ')[0]}, shared with the whole hostel.` : ' Shared with the whole hostel.'}
          </p>
          {!fixing && suggested.length > 0 && keys.length === 0 && (
            <button type='button' data-tour='pick-all' onClick={() => setPicked(suggested)} className='bg-accent mb-3 flex w-full items-center gap-3 rounded-2xl p-3 text-left'>
              <span className='flex-1 text-[13.5px] leading-snug'>
                <b>
                  {suggested.length} meal{suggested.length > 1 ? 's' : ''} you would probably skip.
                </b>{' '}
                Based on your dislikes and how your hostel rates each dish.
              </span>
              <span className='bg-primary rounded-xl px-3 py-2 text-[13px] font-extrabold text-white'>Pick {suggested.length > 1 ? 'all' : 'it'}</span>
            </button>
          )}
          <div className='space-y-2'>
            {days.map((d: any) => (
              <DayCard key={d.day} d={d} picked={keys} fixing={fixing} onToggle={toggle} onEdit={m => setEditing({ ...m, day: d.day, day_name: d.day_name, date: d.date })} />
            ))}
          </div>
          {closed.length > 0 && !fixing && (
            <button type='button' onClick={() => setEarlier(e => !e)} className='text-muted-foreground mt-2 text-xs font-semibold underline-offset-2 hover:underline'>
              {earlier ? 'Hide' : 'Show'} {closed.map((d: any) => d.day_name).join(', ')}: leave has closed
            </button>
          )}
          <p className='text-muted-foreground mt-2 text-xs'>Leave closes at 9 pm the night before. The mess fee stays the same; you pay only for the replacement.</p>
        </section>
      )}

      {keys.length > 0 && !fixing && (
        <Dock>
          <button type='button' data-tour='find-food' onClick={() => setFinding(true)} className='bg-primary rise-in flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left text-[15px] font-extrabold text-white'>
            <span>
              Leave from {keys.length} meal{keys.length > 1 ? 's' : ''}
            </span>
            <span className='flex items-center'>
              Pick replacements <ChevronRight className='size-4' strokeWidth={3} />
            </span>
          </button>
        </Dock>
      )}

      {w && finding && (
        <ReplaceSheet
          which={which}
          keys={keys}
          budgetMax={w.budget_max}
          onClose={() => setFinding(false)}
          onBooked={res => {
            setFinding(false)
            setPicked([])
            setDone(res)
          }}
        />
      )}
      {editing && <FixSheet which={which} cell={editing} onClose={() => setEditing(null)} />}
      <BookedDialog res={done} onClose={() => setDone(null)} />
    </div>
  )
}

function DayCard({ d, picked, fixing, onToggle, onEdit }: { d: any; picked: string[]; fixing: boolean; onToggle: (k: string) => void; onEdit: (m: any) => void }) {
  const main = d.meals.filter((m: any) => m.can_leave)
  const other = d.meals.filter((m: any) => !m.can_leave && m.dishes.length)
  return (
    <div className='tile p-3'>
      <p className='mb-2 px-0.5 text-[15px] font-extrabold'>
        {d.day_name} <span className='text-muted-foreground font-medium'>{shortDate(d.date)}</span>
      </p>
      <div className='space-y-1.5'>
        {main.map((m: any) => {
          const on = picked.includes(m.key)
          const locked = !fixing && (!m.open || Boolean(m.booked))
          return (
            <button
              key={m.key}
              type='button'
              disabled={locked}
              aria-pressed={fixing ? undefined : on}
              onClick={() => (fixing ? onEdit(m) : onToggle(m.key))}
              className={cn(
                'flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                on && !fixing ? 'border-primary bg-accent ring-primary/25 ring-2' : !locked && 'hover:bg-muted/60',
                !m.open && !m.booked && !fixing && 'opacity-55',
                m.booked && 'border-success/30 bg-success/8'
              )}
            >
              <span className='w-11 shrink-0 pt-px text-xs font-bold'>{cap(m.meal)}</span>
              <span className='min-w-0 flex-1'>
                <span className='block text-[13px] leading-snug'>{m.dishes.join(', ')}</span>
                {m.booked ? (
                  <span className='text-success mt-0.5 block text-[11.5px] font-bold'>
                    On leave: {m.booked.item_name}, {m.booked.slot_label.replace(':00', '')}
                  </span>
                ) : !m.open ? (
                  <span className='text-muted-foreground mt-0.5 block text-[11.5px]'>Leave closed</span>
                ) : m.likely_skip ? (
                  <span className='text-primary mt-0.5 block text-[11.5px] font-semibold'>{m.disliked.length ? `You don't eat ${m.disliked.join(', ')}` : m.reasons[0]}</span>
                ) : null}
              </span>
              {fixing ? (
                <Pencil className='text-muted-foreground mt-0.5 size-4' />
              ) : m.booked ? (
                <Art name={dishArt(m.booked.item_id, m.booked.item_name)} size={46} className='-my-1' />
              ) : m.open ? (
                <span className={cn('mt-px grid size-5 place-items-center rounded-md border-2', on ? 'border-primary bg-primary text-white' : 'border-border')}>{on && <Check className='size-3.5' strokeWidth={3.5} />}</span>
              ) : null}
            </button>
          )
        })}
        {other.length > 0 && <p className='text-muted-foreground px-1 text-[11px] leading-relaxed'>{other.map((m: any) => `${cap(m.meal)}: ${m.dishes.join(', ')}`).join('. ')}</p>}
      </div>
    </div>
  )
}

function FixSheet({ which, cell, onClose }: { which: Which; cell: any; onClose: () => void }) {
  const [text, setText] = useState(cell.dishes.join(', '))
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const dishes = text.split(/[,\n]/).map((x: string) => x.trim()).filter(Boolean)
    if (!dishes.length) return toast.error('Add at least one dish.')
    setBusy(true)
    try {
      await api('/menu/edit', { method: 'POST', json: { which, day: cell.day, meal: cell.meal, dishes } })
      toast.success('Menu corrected for your hostel')
      invalidate()
      onClose()
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Sheet open onOpenChange={o => !o && onClose()}>
      <SheetContent side='bottom'>
        <SheetHeader>
          <SheetTitle>
            Correct {cell.day_name} {cell.meal}
          </SheetTitle>
          <SheetDescription>Separate dishes with commas. Everyone in your hostel sees this.</SheetDescription>
        </SheetHeader>
        <div className='space-y-3 px-4 pb-6'>
          <Textarea value={text} onChange={e => setText(e.target.value)} rows={3} aria-label='Dishes' />
          <Button variant='brand' className='h-11 w-full' onClick={save} disabled={busy}>
            {busy && <Loader2 className='animate-spin' />} Save
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ replacements, booked together */

type Pick = { item_id: string; slot: string }

function ReplaceSheet({ which, keys, budgetMax, onClose, onBooked }: { which: Which; keys: string[]; budgetMax: number; onClose: () => void; onBooked: (r: any) => void }) {
  const [budget, setBudget] = useState(budgetMax)
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [picks, setPicks] = useState<Record<string, Pick>>({})
  const [busy, setBusy] = useState(false)
  const wallet = useApi<any>('/wallet')
  const keyStr = keys.join()

  const load = useCallback(async () => {
    setError(null)
    setData(null)
    try {
      const d = await api<any>('/tiffin/leave/options', { method: 'POST', json: { which, meal_keys: keyStr.split(','), budget } })
      setData(d)
      setPicks(Object.fromEntries(d.meals.filter((m: any) => m.pick).map((m: any) => [m.key, { item_id: m.pick.item_id, slot: m.default_slot }])))
    } catch (e) {
      setError(e as ApiError)
    }
  }, [which, keyStr, budget])
  useEffect(() => {
    load()
  }, [load])

  const options = (m: any) => [m.pick, ...m.alternatives].filter(Boolean)
  const chosen = (data?.meals ?? []).flatMap((m: any) => {
    const item = picks[m.key] && options(m).find((c: any) => c.item_id === picks[m.key].item_id)
    return item ? [{ meal: m, item, slot: picks[m.key].slot }] : []
  })
  const total = chosen.reduce((s: number, x: any) => s + x.item.price_rs, 0)
  const short = wallet.data ? Math.max(0, Math.ceil(total - wallet.data.available_rs)) : 0

  const book = async () => {
    setBusy(true)
    try {
      const res = await api<any>('/tiffin/leave/book', {
        method: 'POST',
        json: { which, selections: chosen.map((x: any) => ({ key: x.meal.key, item_id: x.item.item_id, slot: x.slot })) }
      })
      invalidate()
      onBooked(res)
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={o => !o && !busy && onClose()}>
      <SheetContent side='bottom' className='gap-0 p-0 data-[side=bottom]:max-h-[calc(var(--ph)*0.93)] data-[side=bottom]:overflow-hidden'>
        <SheetHeader className='border-b px-4 pt-4 pb-3'>
          <SheetTitle className='text-lg font-extrabold'>Pick your replacements</SheetTitle>
          <SheetDescription>From partner restaurants within 3 km, brought to your hostel gate.</SheetDescription>
          <div className='mt-1 flex items-center gap-1.5 text-xs'>
            <span className='text-muted-foreground mr-1'>Budget a meal</span>
            {[109, 129, 149].map(b => (
              <button
                key={b}
                type='button'
                aria-pressed={budget === b}
                disabled={busy}
                onClick={() => setBudget(b)}
                className={cn('tabular rounded-full border px-2.5 py-1 font-semibold', budget === b && 'border-primary bg-accent text-primary')}
              >
                {rupees(b)}
              </button>
            ))}
          </div>
        </SheetHeader>
        <div className='min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4'>
          {error ? (
            <ErrorBlock message={error.mcpAuth ? 'Swiggy sign-in expired. Reconnect in the ops console.' : error.message} onRetry={load} />
          ) : !data ? (
            <div className='text-muted-foreground flex flex-col items-center gap-2 py-10 text-sm'>
              <Loader2 className='text-primary size-6 animate-spin' /> Searching partner restaurants on Swiggy
            </div>
          ) : (
            <>
              {data.meals.map((m: any, i: number) => (
                <ReplaceMeal key={m.key} first={i === 0} m={m} options={options(m)} pick={picks[m.key]} onChange={p => setPicks(s => ({ ...s, [m.key]: { ...s[m.key], ...p } }))} />
              ))}
              <p className='text-muted-foreground flex items-start gap-1.5 text-[11px]'>
                <PlugZap className='mt-px size-3.5 shrink-0' />
                {data.mcp_calls} Swiggy Food MCP searches{data.mode === 'live' ? '' : ' (simulated catalogue)'}. {data.dishes_checked} dishes checked, {data.eligible} fit your budget, diet and distance.
              </p>
            </>
          )}
        </div>
        {data && (
          <div className='bg-background space-y-2 border-t px-4 pt-3 pb-4'>
            <div className='flex items-center justify-between text-sm'>
              <span className='text-muted-foreground'>
                {chosen.length} meal{chosen.length === 1 ? '' : 's'}
                {wallet.data && `, ${rupees(wallet.data.available_rs)} in your wallet`}
              </span>
              <span className='tabular text-lg font-extrabold'>{rupees(total)}</span>
            </div>
            {short > 0 ? (
              <TopUp short={short} onDone={wallet.reload} />
            ) : (
              <Button variant='brand' data-tour='book' className='h-12 w-full rounded-2xl text-base font-bold' disabled={busy || !chosen.length || !wallet.data} onClick={book}>
                {busy && <Loader2 className='animate-spin' />} Book {chosen.length === 1 ? 'this meal' : `${chosen.length} meals together`}
              </Button>
            )}
            <p className='text-muted-foreground text-center text-[11px]'>
              Skip before 9 pm the night before and you don’t pay.{data.badge_pct > 0 ? ` Prices include your ${data.badge_pct}% badge discount.` : ''}
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

function ReplaceMeal({ m, options, pick, onChange, first }: { m: any; options: any[]; pick?: Pick; onChange: (p: Partial<Pick>) => void; first?: boolean }) {
  return (
    <div data-tour={first ? 'replacement' : undefined} className='rounded-2xl'>
      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0'>
          <p className='text-[16px] font-extrabold tracking-tight'>
            {m.day_name} {m.meal}
          </p>
          <p className='text-muted-foreground line-clamp-1 text-xs'>Instead of {m.dishes.join(', ')}</p>
        </div>
        {pick && <SlotPicker meal={m.meal} value={pick.slot} onChange={slot => onChange({ slot })} />}
      </div>
      {!pick ? (
        <p className='text-muted-foreground mt-2 rounded-xl border border-dashed p-3 text-sm'>No partner dish fits this meal. Try a higher budget.</p>
      ) : (
        <div className='mt-2 grid gap-2' role='radiogroup' aria-label={`Dish for ${m.day_name} ${m.meal}`}>
          {options.map((c: any) => {
            const on = c.item_id === pick.item_id
            return (
              <button
                key={c.item_id}
                type='button'
                role='radio'
                aria-checked={on}
                onClick={() => onChange({ item_id: c.item_id })}
                className={cn('tile flex items-center gap-3 p-1.5 pr-3 text-left transition-shadow', on && 'ring-primary ring-2')}
              >
                <DishTile name={dishArt(c.item_id, c.name)} size={on ? 84 : 60} className='transition-[width,height] duration-200' />
                <span className='min-w-0 flex-1'>
                  <span className='flex items-start gap-1.5 text-[14px] leading-snug font-bold'>
                    <span className='mt-0.5'>
                      <VegMark veg={c.is_veg} />
                    </span>
                    <span className='line-clamp-2'>{c.name}</span>
                  </span>
                  <span className='text-muted-foreground flex items-center gap-1.5 text-xs'>
                    <span className='truncate'>{c.restaurant_name}</span> <Rated value={c.rating} /> <span className='whitespace-nowrap'>{c.distance_km} km</span>
                  </span>
                </span>
                <span className='text-right'>
                  <span className='tabular block text-[16px] font-extrabold'>{rupees(c.price_rs)}</span>
                  <span className='text-muted-foreground tabular block text-[11px] line-through'>{rupees(c.menu_price)}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** After booking: who gets told, and what it did for the League. */
function BookedDialog({ res, onClose }: { res: any; onClose: () => void }) {
  return (
    <Dialog open={!!res} onOpenChange={o => !o && onClose()}>
      {res && (
        <DialogContent className='max-w-sm'>
          <DoneMark />
          <DialogHeader>
            <DialogTitle className='text-center text-xl font-extrabold'>
              {res.booked} meal{res.booked > 1 ? 's' : ''} booked for {rupees(res.total_rs)}
            </DialogTitle>
            <DialogDescription className='text-center'>
              {res.confirmed ? 'Swiggy confirmed every dish is in stock at this price.' : 'Swiggy was busy, so this uses its last saved prices.'}
            </DialogDescription>
          </DialogHeader>
          <div data-tour='booked' className='space-y-3 rounded-2xl'>
            <div>
              <p className='text-muted-foreground mb-2 text-center text-xs font-bold'>At 9 pm the night before each meal</p>
              <div className='grid grid-cols-2 gap-2 text-center text-[13px] leading-snug font-bold'>
                <p className='bg-muted rounded-2xl px-2 pt-1 pb-3'>
                  <Art name='bag' size={56} className='mx-auto' />
                  {res.restaurants} restaurant{res.restaurants > 1 ? 's get' : ' gets'} the order count
                </p>
                <p className='bg-muted rounded-2xl px-2 pt-1 pb-3'>
                  <Art name='thali' size={56} className='mx-auto' />
                  {res.hostel} mess cooks {res.booked} fewer plate{res.booked > 1 ? 's' : ''}
                </p>
              </div>
            </div>
            <LeagueEffect effect={res.league} />
          </div>
          <Button variant='brand' data-tour='booked-done' className='h-12 w-full rounded-2xl text-base font-bold' onClick={onClose}>
            Done
          </Button>
        </DialogContent>
      )}
    </Dialog>
  )
}
