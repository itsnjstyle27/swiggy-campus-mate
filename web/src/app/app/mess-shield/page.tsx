'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import Link from 'next/link'

import { Check, ChevronRight, History, Loader2, Pencil, PlugZap, ShieldCheck, Sparkles, Wallet } from 'lucide-react'
import { toast } from 'sonner'

import { MealRow, VegMark } from '@/components/app/meal-row'
import { MenuSetup } from '@/components/app/menu-setup'
import { Empty, ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { api, ApiError, invalidate } from '@/lib/api'
import { cap, dayTime, rupees, shortDate, weekLabel } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

type Which = 'this' | 'next'

export default function MessShieldPage() {
  const [which, setWhich] = useState<Which>('this')
  const week = useApi<any>(`/mess-shield/week?which=${which}`)
  const [suggestFor, setSuggestFor] = useState<string[] | null>(null)
  const [openCell, setOpenCell] = useState<any>(null)
  const w = week.data

  return (
    <div className='space-y-5'>
      <div>
        <h1 className='text-xl font-extrabold tracking-tight'>Mess Shield</h1>
        <p className='text-muted-foreground text-sm'>Swap the mess meals you&apos;d skip for a ₹99–149 meal at the hostel gate.</p>
      </div>

      <Tabs value={which} onValueChange={v => setWhich(v as Which)}>
        <TabsList className='w-full'>
          <TabsTrigger value='this'>This week</TabsTrigger>
          <TabsTrigger value='next'>Next week</TabsTrigger>
        </TabsList>
      </Tabs>

      {week.loading && !w ? (
        <LoadingBlock rows={4} />
      ) : week.error ? (
        <ErrorBlock message={week.error.message} onRetry={week.reload} />
      ) : !w ? null : w.menu_status === 'missing' ? (
        <>
          <p className='text-muted-foreground text-xs'>
            {w.hostel} · {weekLabel(w.week_start)}
          </p>
          <MenuSetup which={which} canCopy={w.can_copy_last_week} />
          {w.plan.length > 0 && <PlanList plan={w.plan} now={w.now} />}
        </>
      ) : (
        <>
          <Summary w={w} onFind={() => setSuggestFor(w.flagged)} />
          {w.plan.length > 0 && <PlanList plan={w.plan} now={w.now} />}
          <WeekGrid w={w} onOpen={setOpenCell} />
          <MenuHistory which={which} updatedAt={w.menu_updated_at} />
        </>
      )}

      {w && suggestFor && (
        <SuggestSheet which={which} keys={suggestFor} badgePct={w.badge_pct} onClose={() => setSuggestFor(null)} />
      )}
      {w && openCell && (
        <CellSheet
          which={which}
          cell={openCell}
          w={w}
          onClose={() => setOpenCell(null)}
          onReplace={key => {
            setOpenCell(null)
            setSuggestFor([key])
          }}
        />
      )}
    </div>
  )
}

function Summary({ w, onFind }: { w: any; onFind: () => void }) {
  const active = w.plan.filter((m: any) => m.status !== 'skipped').length
  const cap = Math.min(w.max_meals, w.student_max_meals)
  const n = w.flagged.length
  return (
    <section className='from-primary relative overflow-hidden rounded-3xl bg-gradient-to-br to-[#ff7a33] p-5 text-white shadow-sm'>
      <ShieldCheck className='absolute -right-4 -bottom-6 size-32 opacity-15' aria-hidden />
      <p className='text-xs font-semibold opacity-90'>
        {w.hostel} · {weekLabel(w.week_start)}
      </p>
      {n > 0 ? (
        <>
          <p className='mt-1 text-2xl leading-tight font-extrabold'>
            {`${n} meal${n > 1 ? 's' : ''} you'll probably skip`}
          </p>
          <p className='mt-1 text-sm opacity-90'>
            We matched the menu with your dislikes and how your hostel rates these dishes. Replace {n > 1 ? 'them' : 'it'} with a gate-delivered meal.
          </p>
          <button
            type='button'
            onClick={onFind}
            className='text-primary relative mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold shadow-sm transition-colors hover:bg-white/90'
          >
            <Sparkles className='size-4' /> Find replacements
          </button>
        </>
      ) : (
        <>
          <p className='mt-1 text-2xl leading-tight font-extrabold'>
            {active >= cap ? 'Your week is covered' : 'Nothing to replace right now'}
          </p>
          <p className='mt-1 text-sm opacity-90'>
            {active >= cap
              ? `${active} of ${cap} meals planned. Change them before each cut-off.`
              : 'The meals still open this week look fine for you. Tap any meal below to replace it anyway.'}
          </p>
        </>
      )}
      {w.badge_pct > 0 && (
        <p className='mt-3 inline-flex rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold'>Your badge takes {w.badge_pct}% off</p>
      )}
    </section>
  )
}

function PlanList({ plan, now }: { plan: any[]; now: string }) {
  return (
    <section>
      <SectionTitle>Your plan</SectionTitle>
      <div className='space-y-2'>
        {plan.map(m => (
          <MealRow key={m.id} meal={m} now={now} />
        ))}
      </div>
      <p className='text-muted-foreground mt-2 text-xs'>
        Paid from your wallet at each cut-off (lunch: 9 pm the night before, dinner: 2 pm). Skipped meals are never charged.
      </p>
    </section>
  )
}

function risk(p: number, threshold: number) {
  if (p >= threshold) return { label: "You'd likely skip", cls: 'text-destructive', bar: 'bg-destructive' }
  if (p >= threshold * 0.66) return { label: 'Might skip', cls: 'text-[#b26b00] dark:text-warning', bar: 'bg-warning' }
  return { label: 'Looks fine', cls: 'text-success', bar: 'bg-success' }
}

function WeekGrid({ w, onOpen }: { w: any; onOpen: (c: any) => void }) {
  return (
    <section>
      <SectionTitle>
        Mess menu <span className='text-muted-foreground text-xs font-medium'>· tap a meal for details</span>
      </SectionTitle>
      <div className='space-y-2'>
        {w.days.map((d: any) => {
          const shield = d.meals.filter((m: any) => m.shieldable && m.dishes.length)
          const other = d.meals.filter((m: any) => !m.shieldable && m.dishes.length)
          return (
            <div key={d.day} className='bg-card rounded-2xl border p-3'>
              <p className='mb-2 text-sm font-bold'>
                {d.day_name} <span className='text-muted-foreground font-medium'>{shortDate(d.date)}</span>
              </p>
              <div className='grid grid-cols-[minmax(0,1fr)] gap-1.5'>
                {shield.map((m: any) => {
                  const r = risk(m.p_skip, w.threshold)
                  return (
                    <button
                      key={m.key}
                      type='button'
                      onClick={() => onOpen({ ...m, day: d.day, day_name: d.day_name, date: d.date })}
                      className={cn(
                        'hover:bg-muted/60 flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors',
                        m.flagged && 'border-primary/50 bg-accent/60',
                        !m.plannable && !m.planned && 'opacity-60'
                      )}
                    >
                      <span className='w-12 shrink-0 text-xs font-semibold'>{cap(m.meal)}</span>
                      <span className='min-w-0 flex-1'>
                        <span className='block truncate text-[13px]'>{m.dishes.join(', ')}</span>
                        <span className='mt-1 flex items-center gap-2'>
                          {m.planned ? (
                            <span className='text-success flex items-center gap-1 text-[11px] font-bold'>
                              <Check className='size-3' /> {m.planned.status === 'skipped' ? 'Skipped' : `Replaced · ${m.planned.restaurant_name}`}
                            </span>
                          ) : (
                            <>
                              <span className='bg-muted h-1 w-14 overflow-hidden rounded-full' aria-hidden>
                                <span className={cn('block h-full rounded-full', r.bar)} style={{ width: `${Math.round(m.p_skip * 100)}%` }} />
                              </span>
                              <span className={cn('text-[11px] font-semibold whitespace-nowrap', r.cls)}>{r.label}</span>
                              {!m.plannable && <span className='text-muted-foreground truncate text-[11px]'>· closed</span>}
                            </>
                          )}
                        </span>
                      </span>
                      <ChevronRight className='text-muted-foreground size-4 shrink-0' />
                    </button>
                  )
                })}
                {other.length > 0 && (
                  <p className='text-muted-foreground px-1 text-[11px] leading-relaxed'>
                    {other.map((m: any) => `${cap(m.meal)}: ${m.dishes.join(', ')}`).join(' · ')}
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function CellSheet({ which, cell, w, onClose, onReplace }: { which: Which; cell: any; w: any; onClose: () => void; onReplace: (k: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(cell.dishes.join(', '))
  const [busy, setBusy] = useState(false)
  const active = w.plan.filter((m: any) => m.status !== 'skipped').length
  const full = active >= w.max_meals
  const r = risk(cell.p_skip, w.threshold)

  const saveEdit = async () => {
    const dishes = text
      .split(/[,\n]/)
      .map((x: string) => x.trim())
      .filter(Boolean)
    if (!dishes.length) return toast.error('Add at least one dish.')
    setBusy(true)
    try {
      await api('/menu/edit', { method: 'POST', json: { which, day: cell.day, meal: cell.meal, dishes } })
      toast.success('Menu corrected for your hostel')
      invalidate()
      onClose()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={o => !o && onClose()}>
      <SheetContent side='bottom' className='mx-auto max-h-[85dvh] max-w-[440px] overflow-y-auto rounded-t-3xl'>
        <SheetHeader>
          <SheetTitle>
            {cell.day_name} {cell.meal}
          </SheetTitle>
          <SheetDescription>{shortDate(cell.date)} · mess menu</SheetDescription>
        </SheetHeader>
        <div className='space-y-4 px-4 pb-6'>
          {editing ? (
            <div className='space-y-2'>
              <Textarea value={text} onChange={e => setText(e.target.value)} rows={3} aria-label='Dishes, separated by commas' />
              <div className='flex gap-2'>
                <Button variant='outline' className='flex-1' onClick={() => setEditing(false)} disabled={busy}>
                  Cancel
                </Button>
                <Button className='flex-1' onClick={saveEdit} disabled={busy}>
                  {busy && <Loader2 className='animate-spin' />} Save
                </Button>
              </div>
            </div>
          ) : (
            <div className='flex items-start gap-2'>
              <ul className='flex flex-1 flex-wrap gap-1.5'>
                {cell.dishes.map((d: string) => (
                  <li
                    key={d}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[13px]',
                      cell.disliked?.some((x: string) => d.toLowerCase().includes(x.toLowerCase())) && 'border-destructive/40 bg-destructive/5'
                    )}
                  >
                    {d}
                  </li>
                ))}
              </ul>
              <Button size='sm' variant='ghost' onClick={() => setEditing(true)} aria-label='Correct the dishes'>
                <Pencil /> Fix
              </Button>
            </div>
          )}

          <div className='bg-muted rounded-2xl p-3.5'>
            <p className={cn('text-sm font-bold', r.cls)}>
              {r.label} · {Math.round(cell.p_skip * 100)}% chance
            </p>
            <ul className='text-muted-foreground mt-1.5 list-disc space-y-0.5 pl-4 text-[13px]'>
              {cell.reasons.map((x: string) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className='text-muted-foreground mt-2 text-[11px]'>
              Estimate from a model trained on simulated data. It flags meals at {Math.round(w.threshold * 100)}% or more.
            </p>
          </div>

          {cell.planned ? (
            <p className='text-success flex items-center gap-1.5 text-sm font-semibold'>
              <Check className='size-4' /> Already in your plan: {cell.planned.item_name}
            </p>
          ) : !cell.plannable ? (
            <p className='text-muted-foreground text-sm'>The cut-off for this meal has passed.</p>
          ) : full ? (
            <p className='text-muted-foreground text-sm'>You&apos;ve planned {w.max_meals} meals this week, the most Mess Shield covers.</p>
          ) : (
            <Button variant='brand' className='h-11 w-full' onClick={() => onReplace(cell.key)}>
              <Sparkles /> Replace this meal
            </Button>
          )}
          {cell.plannable && !cell.planned && (
            <p className='text-muted-foreground text-center text-xs'>Book by {dayTime(cell.cutoff)}</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function SuggestSheet({ which, keys, badgePct, onClose }: { which: Which; keys: string[]; badgePct: number; onClose: () => void }) {
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [picks, setPicks] = useState<Record<string, { item_id: string; slot: string; on: boolean }>>({})
  const [busy, setBusy] = useState(false)
  const wallet = useApi<any>('/wallet')

  const keyStr = keys.join()
  const load = useCallback(async () => {
    setError(null)
    setData(null)
    try {
      const d = await api<any>('/mess-shield/suggest', { method: 'POST', json: { which, meal_keys: keys } })
      setData(d)
      const p: typeof picks = {}
      for (const m of d.meals) if (m.pick) p[m.key] = { item_id: m.pick.item_id, slot: m.default_slot, on: true }
      setPicks(p)
    } catch (e) {
      setError(e as ApiError)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [which, keyStr])
  useEffect(() => {
    load()
  }, [load])

  const options = (m: any) => [m.pick, ...m.alternatives].filter(Boolean)
  const chosen = useMemo(() => {
    if (!data) return []
    return data.meals
      .filter((m: any) => picks[m.key]?.on)
      .map((m: any) => ({ meal: m, item: options(m).find((c: any) => c.item_id === picks[m.key].item_id), slot: picks[m.key].slot }))
      .filter((x: any) => x.item)
  }, [data, picks])
  const total = chosen.reduce((s: number, x: any) => s + x.item.price_rs, 0)
  const rests = chosen.map((x: any) => x.item.restaurant_id)
  const clash = new Set(rests).size !== rests.length
  const available = wallet.data?.available_rs ?? 0
  const short = Math.max(0, Math.ceil(total - available))

  const subscribe = async () => {
    setBusy(true)
    try {
      const res = await api<any>('/mess-shield/subscribe', {
        method: 'POST',
        json: { which, selections: chosen.map((x: any) => ({ key: x.meal.key, item_id: x.item.item_id, slot: x.slot })) }
      })
      const n = `Booked ${res.booked} meal${res.booked > 1 ? 's' : ''}.`
      if (res.confirmed_with_swiggy >= res.booked)
        toast.success(`${n} Swiggy confirmed ${res.booked > 1 ? 'each dish is' : 'the dish is'} in stock at this price.`)
      else toast.success(n, { description: 'Swiggy was busy, so this uses its last saved price. Nothing is charged until the cut-off.' })
      invalidate()
      onClose()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const topupAndSubscribe = async (amount: number) => {
    setBusy(true)
    try {
      await api('/wallet/topup', { method: 'POST', json: { amount } })
      await wallet.reload()
      toast.success(`Added ${rupees(amount)} (simulated payment)`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={o => !o && !busy && onClose()}>
      <SheetContent side='bottom' className='mx-auto flex max-h-[92dvh] max-w-[440px] flex-col rounded-t-3xl p-0'>
        <SheetHeader className='border-b px-4 pt-4 pb-3'>
          <SheetTitle>Pick your replacements</SheetTitle>
          <SheetDescription>From partner restaurants within 3 km, delivered to your hostel gate.</SheetDescription>
        </SheetHeader>
        <div className='flex-1 space-y-4 overflow-y-auto px-4 py-4'>
          {error ? (
            <ErrorBlock message={error.mcpAuth ? 'Swiggy sign-in expired. Reconnect in the ops console.' : error.message} onRetry={load} />
          ) : !data ? (
            <div className='text-muted-foreground flex flex-col items-center gap-2 py-10 text-sm'>
              <Loader2 className='text-primary size-6 animate-spin' />
              Searching partner restaurants on Swiggy…
            </div>
          ) : data.meals.length === 0 ? (
            <Empty title='Nothing to replace'>{data.note}</Empty>
          ) : (
            <>
              {data.meals.map((m: any) => (
                <SuggestMeal
                  key={m.key}
                  m={m}
                  options={options(m)}
                  state={picks[m.key]}
                  taken={new Set(chosen.filter((x: any) => x.meal.key !== m.key).map((x: any) => x.item.restaurant_id))}
                  onChange={s => setPicks(p => ({ ...p, [m.key]: { ...p[m.key], ...s } }))}
                />
              ))}
              <p className='text-muted-foreground flex items-start gap-1.5 text-[11px]'>
                <PlugZap className='mt-px size-3.5 shrink-0' />
                Found with {data.mcp_calls} Swiggy Food MCP searches ({data.mode === 'live' ? 'live' : 'simulated catalogue'}):{' '}
                {data.candidates_considered} dishes checked, {data.eligible} fit your veg, dislike, distance and ₹99–149 rules.
              </p>
            </>
          )}
        </div>
        {data && data.meals.length > 0 && (
          <div className='bg-background space-y-2 border-t px-4 pt-3 pb-4'>
            {clash && <p className='text-destructive text-xs font-semibold'>Pick a different restaurant for each meal.</p>}
            <div className='flex items-center justify-between text-sm'>
              <span className='text-muted-foreground'>
                {chosen.length} meal{chosen.length === 1 ? '' : 's'} · wallet {rupees(available)} available
              </span>
              <span className='tabular text-lg font-extrabold'>{rupees(Math.round(total * 100) / 100)}</span>
            </div>
            {short > 0 ? (
              <div className='space-y-2'>
                <p className='flex items-center gap-1.5 text-xs'>
                  <Wallet className='size-3.5' /> Add at least {rupees(short)} to your wallet. Unused money stays there.
                </p>
                <div className='grid grid-cols-3 gap-2'>
                  {[Math.max(short, 50), Math.max(300, short), Math.max(500, short)]
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .map(v => (
                      <Button key={v} variant='outline' disabled={busy} onClick={() => topupAndSubscribe(Math.ceil(v / 10) * 10)}>
                        +{rupees(Math.ceil(v / 10) * 10)}
                      </Button>
                    ))}
                </div>
              </div>
            ) : (
              <Button variant='brand' className='h-12 w-full text-base' disabled={busy || !chosen.length || clash} onClick={subscribe}>
                {busy ? <Loader2 className='animate-spin' /> : <ShieldCheck />} Book {chosen.length} meal{chosen.length === 1 ? '' : 's'}
              </Button>
            )}
            <p className='text-muted-foreground text-center text-[11px]'>
              Charged at each cut-off, not now. Skip before the cut-off and you pay nothing. Demo: no real payment or order.
              {badgePct > 0 ? ` Includes your ${badgePct}% badge discount.` : ''}
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

const SLOT_LABEL: Record<string, string> = { lunch_1pm: '1 pm', dinner_8pm: '8 pm', late_10pm: '10 pm' }

function SuggestMeal({
  m,
  options,
  state,
  taken,
  onChange
}: {
  m: any
  options: any[]
  state?: { item_id: string; slot: string; on: boolean }
  taken: Set<string>
  onChange: (s: Partial<{ item_id: string; slot: string; on: boolean }>) => void
}) {
  if (!options.length || !state) {
    return (
      <div className='rounded-2xl border border-dashed p-3.5 text-sm'>
        <p className='font-bold'>
          {m.day_name} {m.meal}
        </p>
        <p className='text-muted-foreground mt-0.5'>No partner dish fits your preferences for this meal. Try widening your cuisines or budget in Profile.</p>
      </div>
    )
  }
  return (
    <div className={cn('rounded-2xl border p-3.5', !state.on && 'opacity-60')}>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <p className='font-bold'>
            {m.day_name} {m.meal}
          </p>
          <p className='text-muted-foreground line-clamp-1 text-xs'>Instead of {m.dishes.join(', ')}</p>
        </div>
        <label className='flex items-center gap-1.5 text-xs font-semibold'>
          <input type='checkbox' className='accent-primary size-4' checked={state.on} onChange={e => onChange({ on: e.target.checked })} />
          Book
        </label>
      </div>
      <div className='mt-3 grid gap-2' role='radiogroup' aria-label={`Dish for ${m.day_name} ${m.meal}`}>
        {options.map((c: any) => {
          const sel = c.item_id === state.item_id
          const clash = taken.has(c.restaurant_id)
          return (
            <button
              key={c.item_id}
              type='button'
              role='radio'
              aria-checked={sel}
              disabled={!state.on}
              onClick={() => onChange({ item_id: c.item_id })}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-2.5 text-left transition-colors',
                sel ? 'border-primary bg-accent/50 ring-primary/30 ring-2' : 'hover:bg-muted/50'
              )}
            >
              <span className='min-w-0 flex-1'>
                <span className='flex items-center gap-1.5 text-[13px] font-semibold'>
                  <VegMark veg={c.is_veg} /> <span className='truncate'>{c.name}</span>
                </span>
                <span className='text-muted-foreground block truncate text-xs'>
                  {c.restaurant_name} · ★ {c.rating?.toFixed(1)} · {c.distance_km} km
                </span>
                {sel && c.why?.length > 0 && <span className='text-muted-foreground mt-1 block text-[11px]'>{c.why.join(' · ')}</span>}
                {clash && <span className='text-destructive mt-1 block text-[11px] font-semibold'>Already used for another meal</span>}
              </span>
              <span className='text-right'>
                <span className='tabular block text-sm font-extrabold'>{rupees(c.price_rs)}</span>
                <span className='text-muted-foreground tabular block text-[11px] line-through'>{rupees(c.menu_price)}</span>
              </span>
            </button>
          )
        })}
      </div>
      {m.slot_options.length > 1 && (
        <div className='mt-3 flex items-center gap-2 text-xs'>
          <span className='text-muted-foreground'>Gate drop</span>
          {m.slot_options.map((s: string) => (
            <button
              key={s}
              type='button'
              disabled={!state.on}
              onClick={() => onChange({ slot: s })}
              aria-pressed={state.slot === s}
              className={cn('rounded-full border px-2.5 py-1 font-semibold', state.slot === s && 'border-primary bg-accent text-primary')}
            >
              {SLOT_LABEL[s] ?? s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function MenuHistory({ which, updatedAt }: { which: Which; updatedAt: string | null }) {
  const [open, setOpen] = useState(false)
  const h = useApi<any[]>(open ? `/menu/history?which=${which}` : null)
  return (
    <section className='pb-2'>
      <button
        type='button'
        onClick={() => setOpen(o => !o)}
        className='text-muted-foreground flex items-center gap-1.5 text-xs font-semibold'
        aria-expanded={open}
      >
        <History className='size-3.5' /> Menu changes{updatedAt ? ` · last ${shortDate(updatedAt)}` : ''}
      </button>
      {open && (
        <div className='mt-2 space-y-1.5'>
          {h.loading && <LoadingBlock rows={1} />}
          {h.data?.length === 0 && <p className='text-muted-foreground text-xs'>No changes yet.</p>}
          {h.data?.map((e, i) => (
            <p key={i} className='bg-card rounded-xl border px-3 py-2 text-xs'>
              <b>
                {e.day_name} {e.meal}
              </b>{' '}
              → {e.after.join(', ') || '(empty)'}
              <span className='text-muted-foreground block'>
                {e.editor ?? 'Someone'} · {e.source.replace(/_/g, ' ')} · {shortDate(e.edited_at)}
              </span>
            </p>
          ))}
        </div>
      )}
      <p className='text-muted-foreground mt-3 text-[11px]'>
        Wrong dish? Tap the meal and fix it. <Link href='/app/profile' className='underline'>Update your dislikes</Link> to improve picks.
      </p>
    </section>
  )
}

