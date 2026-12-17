'use client'

import { useEffect, useState, type ReactNode } from 'react'

import { useRouter } from 'next/navigation'

import { ArrowRight, Check, Clock, Loader2, Minus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'

import { Art, DishTile } from '@/components/app/art'
import { Stars } from '@/components/app/food-bits'
import { BadgeIcon, RewardMoment, WeekDots } from '@/components/app/league-bits'
import { VegMark } from '@/components/app/meal-row'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { api, invalidate } from '@/lib/api'
import { dishArt, restaurantArt } from '@/lib/art'
import { useCart } from '@/lib/cart'
import { dayTime, deadline, relative, rupees, weekLabel } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const STATUS: Record<string, { label: string; cls: string }> = {
  met: { label: 'Present', cls: 'bg-success/15 text-success' },
  saved: { label: 'Revived', cls: 'bg-accent text-primary' },
  missed: { label: 'Missed', cls: 'bg-destructive/10 text-destructive' },
  at_risk: { label: 'Revive it', cls: 'bg-warning/20 text-[#8a5a00] dark:text-warning' },
  in_progress: { label: 'This week', cls: 'bg-muted text-foreground' }
}

/** Run an API call, show the result as a toast and refresh every open view. */
async function act(fn: () => Promise<unknown>, done: string) {
  try {
    await fn()
    toast.success(done)
    invalidate()
    return true
  } catch (e) {
    toast.error((e as Error).message)
    return false
  }
}

export default function AttendancePage() {
  const league = useApi<any>('/league')
  const [partnerOpen, setPartnerOpen] = useState(false)
  const loaded = Boolean(league.data)
  useEffect(() => {
    const id = window.location.hash.slice(1)
    const t = loaded && id ? setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) : undefined
    return () => clearTimeout(t)
  }, [loaded])

  if (league.loading && !league.data) return <LoadingBlock rows={5} />
  if (league.error) return <ErrorBlock message={league.error.message} onRetry={league.reload} />
  const a = league.data
  if (!a?.enrolled) return null

  return (
    <div className='space-y-4'>
      <RewardMoment rewards={a.rewards} />
      {a.at_risk && <SaveSection a={a} />}
      <StreakCard a={a} />
      <RunCard a={a} />
      <BadgeCard a={a} />

      <section className='space-y-3 pt-2'>
        <SectionTitle>Two ways to save a streak</SectionTitle>
        <ProxyCard a={a} onPickPartner={() => setPartnerOpen(true)} />
        <BacklogCard a={a} />
      </section>

      <section className='pt-2'>
        <SectionTitle>Register</SectionTitle>
        <div className='tile divide-y'>
          {a.register.map((w: any) => {
            const s = STATUS[w.status]
            return (
              <div key={w.week_start} className='flex items-center gap-3 px-3.5 py-2.5'>
                <div className='min-w-0 flex-1'>
                  <p className='text-[13.5px] font-bold'>{weekLabel(w.week_start)}</p>
                  <p className='text-muted-foreground text-[12px]'>
                    {w.orders} order{w.orders === 1 ? '' : 's'}
                    {w.streak_after > 0 && w.status !== 'in_progress' && w.status !== 'at_risk' ? `, streak week ${w.streak_after}` : ''}
                    {w.note ? `. ${w.note}` : ''}
                  </p>
                </div>
                {w.coupon_rs > 0 && <span className='tabular text-success text-[13px] font-bold'>+{rupees(w.coupon_rs)}</span>}
                <span className={cn('w-[76px] rounded-full px-2 py-1 text-center text-[11px] font-bold', s.cls)}>{s.label}</span>
              </div>
            )
          })}
        </div>
      </section>

      {partnerOpen && <PartnerSheet current={a.proxy.partner} onClose={() => setPartnerOpen(false)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ Weekly Streak */

function StreakCard({ a }: { a: any }) {
  const wk = a.this_week
  const items: any[] = wk.items
  const top = a.coupon_ladder.at(-1).value_rs
  return (
    <section className='tile p-4' data-tour='streak'>
      <div className='flex items-center'>
        <div className='min-w-0 flex-1'>
          <p className='text-muted-foreground text-[13px] font-bold'>Weekly Streak</p>
          <p className='tabular mt-1 text-[46px] leading-none font-extrabold tracking-[-0.04em]'>
            {a.streak} <span className='text-[19px] tracking-tight'>week{a.streak === 1 ? '' : 's'}</span>
          </p>
          <div className='mt-3'>
            <WeekDots orders={wk.orders} target={a.target} />
          </div>
        </div>
        <Art name='flame' size={116} eager className={cn('-mr-1', a.at_risk && 'opacity-50 grayscale')} />
      </div>
      <p className='mt-3 text-[14px] leading-snug'>
        {a.at_risk ? (
          <b>This week counts once last week is revived.</b>
        ) : wk.met ? (
          <>
            <b className='text-success'>This week is done{a.coupon.earned_rs ? `: ${rupees(a.coupon.earned_rs)} earned` : ''}.</b> Week {a.coupon.next_week} pays {rupees(a.coupon.next_rs)}.
          </>
        ) : (
          <>
            <b>
              {wk.needed} more order{wk.needed > 1 ? 's' : ''} by Sunday midnight
            </b>
            {a.coupon.next_rs > 0 ? ` for a ${rupees(a.coupon.next_rs)} coupon.` : ' to start your streak.'} Closes {relative(wk.closes_at, a.now)}.
          </>
        )}
      </p>

      <ol className='mt-5 grid grid-cols-5 items-end gap-1.5' aria-label='Coupon for each streak week'>
        {a.coupon_ladder.map((c: any) => {
          const last = c.week === 6
          const passed = a.streak >= c.week && !(last && !wk.met)
          const next = last ? a.coupon.next_week >= 6 : a.coupon.next_week === c.week
          return (
            <li key={c.week} className='text-center' aria-current={next ? 'step' : undefined}>
              <span className={cn('tabular block text-[15px] font-extrabold', next ? 'text-primary' : !passed && 'text-muted-foreground')}>{rupees(c.value_rs)}</span>
              <span
                className={cn('mt-1 flex items-end justify-center rounded-t-lg pb-1.5', next ? 'bg-primary text-white' : passed ? 'bg-success text-white' : 'bg-foreground/8')}
                style={{ height: 18 + (c.value_rs / top) * 52 }}
              >
                {passed && !next && <Check className='size-4' strokeWidth={3.5} />}
              </span>
              <span className='text-muted-foreground mt-1 block text-[10.5px] font-bold'>{last ? 'Week 6 on' : `Week ${c.week}`}</span>
            </li>
          )
        })}
      </ol>

      {(items.length > 0 || a.upcoming.length > 0) && (
        <ul className='mt-4 space-y-1.5 border-t pt-3'>
          {items.map((it, i) => (
            <li key={i} className='flex items-start gap-2 text-[13px]'>
              {it.counts ? <Check className='text-success mt-px size-4 shrink-0' strokeWidth={3} /> : <Minus className='text-muted-foreground mt-px size-4 shrink-0' />}
              <span className='min-w-0 flex-1 font-semibold'>
                {it.label}
                {it.note && <span className='text-muted-foreground font-normal'> ({it.note})</span>}
              </span>
              {it.amount_rs != null && <span className='tabular text-muted-foreground text-xs'>{rupees(it.amount_rs)}</span>}
            </li>
          ))}
          {a.upcoming.map((it: any, i: number) => (
            <li key={`u${i}`} className='text-muted-foreground flex items-start gap-2 text-[13px]'>
              <Clock className='mt-px size-4 shrink-0' />
              <span className='min-w-0 flex-1'>
                {it.label} <span className='text-[11.5px]'>(counts when delivered, {dayTime(it.at)})</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ Daily Run: thirty days, three prizes */

const PRIZE: Record<number, string> = { 10: 'trophy', 20: 'bag', 30: 'gift' }

function RunCard({ a }: { a: any }) {
  const r = a.run
  const total = r.bonuses.at(-1).days
  return (
    <section id='run' className='tile scroll-mt-3 p-4' data-tour='run'>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <p className='text-muted-foreground text-[13px] font-bold'>Daily Run</p>
          <p className='tabular mt-1 text-[46px] leading-none font-extrabold tracking-[-0.04em]'>
            {r.days} <span className='text-[19px] tracking-tight'>day{r.days === 1 ? '' : 's'}</span>
          </p>
        </div>
        <span
          className={cn(
            'rounded-full px-3 py-1.5 text-[12px] font-extrabold',
            r.ordered_today ? 'bg-success/15 text-success' : r.days > 0 ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
          )}
        >
          {r.ordered_today ? 'Today is done' : r.days > 0 ? 'Order by midnight' : 'Not started'}
        </span>
      </div>

      <ol className='mt-4 grid grid-cols-10 gap-1' role='img' aria-label={`Day ${r.lap_day} of ${total}`}>
        {Array.from({ length: total }, (_, i) => i + 1).map(d => {
          const done = d <= r.lap_day
          const today = d === r.lap_day + 1 && !r.ordered_today
          const prize = PRIZE[d]
          return (
            <li
              key={d}
              className={cn(
                'tabular relative grid aspect-square place-items-center rounded-lg text-[11px] font-extrabold transition-colors',
                done ? 'bg-primary text-white' : 'bg-foreground/6 text-muted-foreground',
                today && 'ring-primary ring-2'
              )}
            >
              {prize ? <Art name={prize} size={44} className={cn('absolute -top-2.5 drop-shadow-md', !done && !today && 'opacity-90')} /> : done ? <Check className='size-3.5' strokeWidth={4} /> : d}
            </li>
          )
        })}
      </ol>
      <ul className='mt-4 grid grid-cols-3 gap-2 text-[12px] leading-tight'>
        {r.bonuses.map((b: any) => (
          <li key={b.days} className={cn(b.days === r.next_bonus.days && !b.reached ? 'text-foreground' : 'text-muted-foreground')}>
            <b className={cn('block text-[13px]', b.reached && 'text-success')}>Day {b.days}</b> {b.label}
          </li>
        ))}
      </ul>
      <p className='text-muted-foreground mt-3 border-t pt-3 text-xs'>Miss a day and only the Run restarts. Proxy and Backlog don’t apply here.{r.best > r.days ? ` Your best is ${r.best} days.` : ''}</p>
    </section>
  )
}

/* ------------------------------------------------------------------ badges */

function BadgeCard({ a }: { a: any }) {
  return (
    <section id='badges' className='tile scroll-mt-3 p-4' data-tour='badges'>
      <div className='flex items-baseline justify-between'>
        <p className='text-[17px] font-extrabold tracking-tight'>Badges</p>
        <p className='text-muted-foreground text-[13px]'>
          <b className='text-foreground tabular'>{a.streak_orders}</b> order{a.streak_orders === 1 ? '' : 's'} in this streak
        </p>
      </div>
      <ul className='mt-3 grid grid-cols-3 gap-2 text-center'>
        {a.badges.map((b: any) => (
          <li key={b.key} className='flex flex-col items-center'>
            <BadgeIcon badge={b.key} size='lg' dim={!b.held} className='scale-125' />
            <p className='mt-3 text-[15px] font-extrabold'>{b.name}</p>
            <p className={cn('text-[12px] font-bold', b.held ? 'text-success' : 'text-primary')}>{b.held ? 'Earned' : `${b.orders - a.streak_orders} to go`}</p>
            <p className='text-muted-foreground mt-1.5 text-[11.5px] leading-snug'>
              {b.bonus}
              <b className='text-foreground block'>{b.tiffin_pct}% off Tiffin</b>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ------------------------------------------------------------------ Proxy and Backlog */

function Face({ name, tone = 'plain' }: { name: string; tone?: 'plain' | 'brand' }) {
  return <span className={cn('grid size-12 shrink-0 place-items-center rounded-full text-lg font-extrabold', tone === 'brand' ? 'bg-primary text-white' : 'bg-[#1e1f24] text-white dark:bg-white dark:text-[#1e1f24]')}>{name[0]}</span>
}

function WayCard({ title, children, tour }: { title: string; children: ReactNode; tour?: string }) {
  return (
    <div className='tile p-4' data-tour={tour}>
      <p className='text-[16px] font-extrabold tracking-tight'>{title}</p>
      {children}
    </div>
  )
}

function ProxyCard({ a, onPickPartner }: { a: any; onPickPartner: () => void }) {
  const me = useApi<any>('/me')
  const p = a.proxy
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const use = async () => {
    setBusy(true)
    if (await act(() => api('/league/proxy', { method: 'POST' }), `${p.partner.name} covered one order for you`)) setAsk(false)
    setBusy(false)
  }
  return (
    <WayCard title='Proxy' tour='proxy-card'>
      <p className='text-muted-foreground mt-0.5 text-[13.5px] leading-snug'>Once a week, borrow one order from your partner. It comes off their count.</p>
      <div className='mt-3 flex items-center gap-3'>
        {p.partner ? (
          <>
            <Face name={p.partner.name} />
            <span className='min-w-0 flex-1 text-center'>
              <span className='bg-foreground/12 relative block h-0.5 rounded-full'>
                <span className={cn('absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-[11.5px] font-extrabold whitespace-nowrap', p.used_this_week ? 'bg-success text-white' : 'bg-accent text-primary')}>
                  {p.used_this_week ? '1 order borrowed' : '1 order'}
                </span>
              </span>
            </span>
            <Face name={me.data?.name ?? 'Y'} tone='brand' />
          </>
        ) : (
          <p className='text-muted-foreground flex-1 text-sm'>No partner yet. Pick one verified friend.</p>
        )}
      </div>
      <div className='mt-3 flex items-center justify-between gap-3 text-[13px]'>
        <p>
          {p.partner && (
            <>
              <b>{p.partner.name}</b>
              {!p.partner.verified && <span className='text-muted-foreground'> (not verified yet)</span>}
              {p.partner_orders_this_week != null && (
                <span className='text-muted-foreground'>
                  {' '}
                  has {p.partner_orders_this_week} order{p.partner_orders_this_week === 1 ? '' : 's'} this week
                </span>
              )}
            </>
          )}
        </p>
        <button type='button' onClick={onPickPartner} className='text-primary shrink-0 font-bold'>
          {p.partner ? 'Change' : 'Pick a partner'}
        </button>
      </div>
      {p.available ? (
        <Button variant='brand' data-tour='borrow' className='mt-3 h-12 w-full rounded-2xl text-[15px] font-bold' onClick={() => setAsk(true)}>
          Borrow an order
        </Button>
      ) : (
        p.partner && <p className='text-muted-foreground bg-muted mt-3 rounded-xl px-3 py-2 text-[13px]'>{p.reason}</p>
      )}
      <Dialog open={ask} onOpenChange={setAsk}>
        <DialogContent className='max-w-sm' showCloseButton={false}>
          <DialogHeader>
            <DialogTitle className='text-lg font-extrabold'>Borrow an order from {p.partner?.name}?</DialogTitle>
            <DialogDescription>
              {p.partner_would_drop_below_target
                ? `${p.partner?.name} has ${p.partner_orders_this_week} this week. Borrowing one leaves them short of ${a.target}, so they would need another order before Sunday midnight.`
                : `${p.partner?.name} has ${p.partner_orders_this_week} orders this week and stays on target.`}{' '}
              It counts for your week and badge, but not for your Daily Run.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className='flex-row'>
            <Button variant='outline' className='h-11 flex-1 rounded-xl' onClick={() => setAsk(false)} disabled={busy}>
              Not now
            </Button>
            <Button variant='brand' data-tour='borrow-yes' className='h-11 flex-1 rounded-xl' onClick={use} disabled={busy}>
              {busy && <Loader2 className='animate-spin' />} Borrow it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </WayCard>
  )
}

function BacklogCard({ a }: { a: any }) {
  const b = a.backlogs
  return (
    <WayCard title='Backlog'>
      <p className='text-muted-foreground mt-0.5 text-[13.5px] leading-snug'>Twice per streak, revive a missed week: order from a restaurant you’ve never tried, or refer a friend who joins and orders.</p>
      <div className='mt-2 flex items-center gap-1'>
        {Array.from({ length: b.allowed }).map((_, i) => (
          <Art key={i} name='flame' size={44} className={cn(i >= b.left && 'opacity-30 grayscale')} />
        ))}
        <span className='ml-2 text-[13px] leading-snug'>
          <b>
            {b.left} of {b.allowed} left
          </b>
          <span className='text-muted-foreground block'>{a.at_risk ? 'Use one above' : 'No missed week to revive'}</span>
        </span>
      </div>
    </WayCard>
  )
}

function SaveSection({ a }: { a: any }) {
  const r = a.at_risk
  const list = useApi<any[]>('/league/backlog/restaurants')
  const cart = useCart()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [friend, setFriend] = useState({ name: '', email: '' })
  const guard = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true)
    const ok = await act(fn, done)
    setBusy(false)
    return ok
  }
  const order = (rest: any, it: any) => {
    cart.fill([{ qty: 1, dish: { id: it.id, name: it.name, price: it.price, isVeg: it.is_veg, restaurantId: rest.id, restaurantName: rest.name } }])
    router.push('/app/cart')
  }

  return (
    <section id='save' className='scroll-mt-3 space-y-5'>
      <div className='rounded-[1.5rem] bg-[#1e1f24] p-5 text-white' data-tour='risk'>
        <p className='text-[26px] leading-[1.08] font-extrabold tracking-tight'>One order brings your <span className='whitespace-nowrap'>{r.streak}-week</span> streak back</p>
        <p className='mt-2 text-[14px] leading-snug text-white/80'>
          You missed the week of {weekLabel(r.week_start)}. Use a Backlog by {deadline(r.deadline)}, or your streak{r.badge ? ` and ${r.badge} badge restart` : ' restarts'}.
        </p>
        <p className='mt-3 flex items-center gap-1 text-[13px] font-bold'>
          {Array.from({ length: a.backlogs.allowed }).map((_, i) => (
            <Art key={i} name='flame' size={30} className={cn(i >= a.backlogs.left && 'opacity-40 grayscale')} />
          ))}
          <span className='ml-1'>
            {a.backlogs.left} Backlog{a.backlogs.left === 1 ? '' : 's'} left
          </span>
        </p>
      </div>

      <div>
        <SectionTitle>Order from somewhere new</SectionTitle>
        {list.error && <ErrorBlock message={list.error.message} onRetry={list.reload} />}
        {list.loading && !list.data && <LoadingBlock rows={2} />}
        <div className='no-scrollbar snap-row -mx-4 flex gap-3 overflow-x-auto px-4 pb-2'>
          {list.data?.map((rest, i) => {
            const it = rest.items[0]
            if (!it) return null
            return (
              <article key={rest.id} className='tile flex w-[214px] shrink-0 snap-start flex-col p-2.5'>
                <div className='relative'>
                  <DishTile name={dishArt(it.id, it.name) || restaurantArt(rest.id)} size={194} className='!h-[136px] rounded-2xl' />
                  {rest.sponsored && <span className='absolute top-2 left-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white'>Ad</span>}
                </div>
                <p className='mt-2.5 flex items-center justify-between gap-2 px-1'>
                  <span className='truncate text-[15px] font-extrabold'>{rest.name}</span>
                  <Stars value={rest.rating} small />
                </p>
                <p className='text-muted-foreground flex items-center gap-1.5 px-1 text-[12.5px]'>
                  <VegMark veg={it.is_veg} /> <span className='truncate'>{it.name}</span>
                </p>
                <p className='text-muted-foreground px-1 text-[12.5px]'>{rest.distance_km} km away</p>
                <Button variant='brand' data-tour={i === 0 ? 'revive' : undefined} className='mt-2.5 h-10 w-full rounded-xl font-bold' onClick={() => order(rest, it)}>
                  Order, {rupees(it.price)} <ArrowRight />
                </Button>
              </article>
            )
          })}
        </div>
      </div>

      <div className='tile p-4'>
        <p className='text-[16px] font-extrabold tracking-tight'>Or bring a friend</p>
        {r.referral ? (
          <div className='mt-2 text-[13.5px]'>
            <p>
              <b>{r.referral.friend_name}</b> is invited. Your week is revived when they join Student Rewards and order this week.
            </p>
            <Button
              variant='outline'
              className='mt-3 h-11 w-full rounded-xl border-dashed'
              disabled={busy}
              onClick={() => guard(() => api(`/demo/referral/${r.referral.id}/order`, { method: 'POST' }), `${r.referral.friend_name} joined and ordered. Your week is revived.`)}
            >
              Demo: {r.referral.friend_name} joins and orders
            </Button>
          </div>
        ) : (
          <form
            className='mt-1 space-y-2'
            onSubmit={async e => {
              e.preventDefault()
              if (await guard(() => api('/league/backlog/referral', { method: 'POST', json: friend }), `Invite ready for ${friend.name}`)) setFriend({ name: '', email: '' })
            }}
          >
            <p className='text-muted-foreground text-[13.5px] leading-snug'>Your week is revived when a friend joins Student Rewards and orders this week.</p>
            <div className='grid grid-cols-2 gap-2'>
              <Input required minLength={2} placeholder='Name' className='h-11' value={friend.name} onChange={e => setFriend({ ...friend, name: e.target.value })} aria-label="Friend's name" />
              <Input required type='email' placeholder='College email' className='h-11' value={friend.email} onChange={e => setFriend({ ...friend, email: e.target.value })} aria-label="Friend's college email" />
            </div>
            <Button type='submit' variant='outline' className='h-11 w-full rounded-xl' disabled={busy}>
              <UserPlus /> Invite
            </Button>
          </form>
        )}
      </div>
    </section>
  )
}

function PartnerSheet({ current, onClose }: { current: any; onClose: () => void }) {
  const list = useApi<any[]>('/league/partner-candidates')
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState({ name: '', email: '' })
  const choose = async (body: any) => {
    setBusy(true)
    if (await act(() => api('/league/partner', { method: 'POST', json: body }), 'Partner set. You can change it after 4 weeks.')) onClose()
    setBusy(false)
  }
  return (
    <Sheet open onOpenChange={o => !o && onClose()}>
      <SheetContent side='bottom'>
        <SheetHeader>
          <SheetTitle className='text-lg font-extrabold'>Pick your partner</SheetTitle>
          <SheetDescription>One verified friend. You can each borrow one order a week from the other.</SheetDescription>
        </SheetHeader>
        <div className='space-y-4 px-4 pb-6'>
          {list.loading && !list.data && <LoadingBlock rows={2} />}
          <div className='divide-y'>
            {list.data?.map(s => (
              <button
                key={s.id}
                type='button'
                disabled={busy || current?.id === s.id}
                onClick={() => choose({ partner_id: s.id })}
                className='flex w-full items-center gap-3 py-2.5 text-left disabled:opacity-60'
              >
                <span className='bg-accent text-primary grid size-10 place-items-center rounded-full font-extrabold'>{s.name[0]}</span>
                <span className='flex-1 font-bold'>{s.name}</span>
                <span className={cn('text-sm', current?.id === s.id ? 'text-muted-foreground' : 'text-primary font-bold')}>{current?.id === s.id ? 'Current' : 'Pick'}</span>
              </button>
            ))}
            {list.data?.length === 0 && <p className='text-muted-foreground text-sm'>No verified students are free right now.</p>}
          </div>
          <form
            onSubmit={e => {
              e.preventDefault()
              choose({ invite_name: invite.name, invite_email: invite.email })
            }}
            className='space-y-2 border-t pt-4'
          >
            <p className='text-sm font-bold'>Or invite a friend</p>
            <p className='text-muted-foreground text-xs'>Proxy works once they verify with Student Rewards.</p>
            <Input required placeholder='Name' className='h-11' value={invite.name} onChange={e => setInvite({ ...invite, name: e.target.value })} aria-label='Name' />
            <Input required type='email' placeholder='College email' className='h-11' value={invite.email} onChange={e => setInvite({ ...invite, email: e.target.value })} aria-label='College email' />
            <Button type='submit' variant='outline' className='h-11 w-full rounded-xl' disabled={busy}>
              <UserPlus /> Invite as partner
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  )
}
