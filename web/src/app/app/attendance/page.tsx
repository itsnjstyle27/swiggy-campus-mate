'use client'

import { useEffect, useState } from 'react'

import { AlertTriangle, ArrowLeftRight, Check, Clock, Gift, HandHeart, Loader2, Megaphone, Minus, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'

import { BadgeCelebration, BadgeIcon, WeekDots } from '@/components/app/attendance-bits'
import { VegMark } from '@/components/app/meal-row'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { api, invalidate } from '@/lib/api'
import { dayTime, deadline, relative, rupees, shortDate, time12, weekLabel } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const STATUS: Record<string, { label: string; cls: string }> = {
  met: { label: 'Present', cls: 'bg-success/15 text-success' },
  saved: { label: 'Saved', cls: 'bg-accent text-primary' },
  missed: { label: 'Missed', cls: 'bg-destructive/10 text-destructive' },
  at_risk: { label: 'At risk', cls: 'bg-warning/20 text-[#8a5a00] dark:text-warning' },
  pending_save: { label: 'At risk', cls: 'bg-warning/20 text-[#8a5a00] dark:text-warning' },
  in_progress: { label: 'This week', cls: 'bg-muted text-foreground' }
}

export default function AttendancePage() {
  const att = useApi<any>('/attendance')
  const [partnerOpen, setPartnerOpen] = useState(false)
  const loaded = Boolean(att.data)
  useEffect(() => {
    if (loaded && window.location.hash === '#save') document.getElementById('save')?.scrollIntoView({ behavior: 'smooth' })
  }, [loaded])

  if (att.loading && !att.data) return <LoadingBlock rows={5} />
  if (att.error) return <ErrorBlock message={att.error.message} onRetry={att.reload} />
  const a = att.data
  if (!a?.enrolled) return null

  return (
    <div className='space-y-6'>
      <BadgeCelebration rewards={a.rewards} />
      <div>
        <h1 className='text-xl font-extrabold tracking-tight'>Swiggy Attendance</h1>
        <p className='text-muted-foreground text-sm'>
          {a.target} orders a week keeps your streak. Orders of {rupees(149)}+ and Mess Shield meals count.
        </p>
      </div>

      <section className='bg-card rounded-3xl border p-5'>
        <div className='flex items-center gap-4'>
          {a.badge ? <BadgeIcon badge={a.badge.key} size='lg' /> : <span className='bg-muted grid size-16 place-items-center rounded-full text-2xl font-extrabold'>{a.streak}</span>}
          <div className='flex-1'>
            <p className='text-2xl font-extrabold tracking-tight'>
              {a.streak} week{a.streak === 1 ? '' : 's'} <span className='text-muted-foreground text-base font-semibold'>streak</span>
            </p>
            <p className='text-muted-foreground text-sm'>
              {a.badge ? `${a.badge.name} badge · ${a.badge.perk_pct}% off Mess Shield` : 'No badge yet'}
            </p>
          </div>
        </div>
        <div className='bg-muted/60 mt-4 flex items-center justify-between rounded-2xl p-3'>
          <div>
            <p className='text-sm font-bold'>{a.this_week.needed === 0 ? 'This week: present' : `This week: ${a.this_week.needed} to go`}</p>
            <p className='text-muted-foreground text-xs'>Closes {relative(a.this_week.closes_at, a.now)} (Sunday midnight)</p>
          </div>
          <WeekDots orders={a.this_week.orders} target={a.target} />
        </div>
        {a.this_week.items.length > 0 && (
          <ul className='mt-3 space-y-1.5'>
            {a.this_week.items.map((it: any, i: number) => (
              <li key={i} className='flex items-center gap-2 text-[13px]'>
                {it.counts ? <Check className='text-success size-4 shrink-0' /> : <Minus className='text-muted-foreground size-4 shrink-0' />}
                <span className='min-w-0 flex-1 truncate'>
                  {it.label}
                  {it.note && <span className='text-muted-foreground'> · {it.note}</span>}
                </span>
                {it.amount_rs != null && <span className='tabular text-muted-foreground text-xs'>{rupees(it.amount_rs)}</span>}
              </li>
            ))}
          </ul>
        )}
        {a.upcoming?.length > 0 && (
          <ul className='mt-1.5 space-y-1.5'>
            {a.upcoming.map((it: any, i: number) => (
              <li key={i} className='text-muted-foreground flex items-center gap-2 text-[13px]'>
                <Clock className='size-4 shrink-0' />
                <span className='min-w-0 flex-1'>
                  <span className='block truncate'>{it.label}</span>
                  <span className='block text-[11px]'>Booked · counts once delivered, {dayTime(it.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {a.at_risk && <SaveSection a={a} />}

      <ProxyCard a={a} onPickPartner={() => setPartnerOpen(true)} />

      <BadgeLadder a={a} />

      <Rewards rewards={a.rewards} />

      <section>
        <SectionTitle>Register</SectionTitle>
        <div className='bg-card divide-y rounded-2xl border'>
          {a.register.map((w: any) => {
            const s = STATUS[w.status] ?? STATUS.in_progress
            return (
              <div key={w.week_start} className='flex items-center gap-3 px-3.5 py-2.5'>
                <div className='min-w-0 flex-1'>
                  <p className='text-[13px] font-semibold'>{weekLabel(w.week_start)}</p>
                  <p className='text-muted-foreground truncate text-[11px]'>
                    {w.orders} order{w.orders === 1 ? '' : 's'}
                    {w.note ? ` · ${w.note}` : ''}
                  </p>
                </div>
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', s.cls)}>{s.label}</span>
                <span className='tabular text-muted-foreground w-6 text-right text-xs font-semibold'>{w.streak_after}</span>
              </div>
            )
          })}
        </div>
        <p className='text-muted-foreground mt-1.5 text-right text-[11px]'>Number on the right: your streak after that week</p>
      </section>

      <HowItWorks a={a} />

      {partnerOpen && <PartnerSheet current={a.proxy.partner} onClose={() => setPartnerOpen(false)} />}
    </div>
  )
}

function SaveSection({ a }: { a: any }) {
  const r = a.at_risk
  const list = useApi<any[]>('/attendance/backlog/restaurants')
  const [confirm, setConfirm] = useState<{ rest: any; item: any } | null>(null)
  const [busy, setBusy] = useState(false)
  const [friend, setFriend] = useState({ name: '', email: '' })

  const order = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      await api('/orders', {
        method: 'POST',
        json: { restaurant_id: confirm.rest.id, items: [{ menu_item_id: confirm.item.id, quantity: 1 }], purpose: 'backlog' }
      })
      toast.success('Week saved with a Backlog. Your streak is safe.')
      setConfirm(null)
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const refer = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/attendance/backlog/referral', { method: 'POST', json: friend })
      toast.success(`${friend.name} joined and ordered. Week saved!`)
      setFriend({ name: '', email: '' })
      invalidate()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id='save' className='border-warning/50 bg-warning/5 scroll-mt-20 rounded-3xl border p-4'>
      <div className='flex items-start gap-3'>
        <AlertTriangle className='text-warning mt-0.5 size-5 shrink-0' />
        <div>
          <p className='font-bold'>Save the week of {weekLabel(r.week_start)}</p>
          <p className='text-muted-foreground text-sm'>
            You missed the target. Use a Backlog by <b className='text-foreground'>{deadline(r.deadline)}</b> ({relative(r.deadline, a.now)}) or drop a badge
            level. {r.backlogs_left} Backlog{r.backlogs_left === 1 ? '' : 's'} left this streak.
          </p>
        </div>
      </div>

      {r.backlogs_left > 0 && (
        <>
          <p className='mt-4 mb-2 text-sm font-bold'>Option 1 · Try a restaurant you&apos;ve never ordered from</p>
          {list.loading && <LoadingBlock rows={2} />}
          <div className='no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1'>
            {list.data?.map(rest => (
              <div key={rest.id} className='bg-card w-60 shrink-0 rounded-2xl border p-3'>
                <div className='flex items-start justify-between gap-2'>
                  <p className='text-sm leading-tight font-bold'>{rest.name}</p>
                  {rest.sponsored && (
                    <span className='bg-muted text-muted-foreground flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold'>
                      <Megaphone className='size-3' /> Ad
                    </span>
                  )}
                </div>
                <p className='text-muted-foreground text-xs'>
                  ★ {rest.rating} · {rest.distance_km} km · {rest.cuisines.slice(0, 2).join(', ')}
                </p>
                <div className='mt-2 space-y-1'>
                  {rest.items.slice(0, 2).map((it: any) => (
                    <button
                      key={it.id}
                      type='button'
                      onClick={() => setConfirm({ rest, item: it })}
                      className='hover:bg-muted flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs'
                    >
                      <VegMark veg={it.is_veg} />
                      <span className='flex-1 truncate'>{it.name}</span>
                      <b className='tabular'>{rupees(it.price)}</b>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <p className='mt-4 mb-2 text-sm font-bold'>Option 2 · Bring a friend</p>
          <form onSubmit={refer} className='space-y-2'>
            <p className='text-muted-foreground text-xs'>Counts once your friend verifies their college email and places a first order.</p>
            <div className='grid grid-cols-2 gap-2'>
              <Input required minLength={2} placeholder='Friend’s name' value={friend.name} onChange={e => setFriend({ ...friend, name: e.target.value })} aria-label="Friend's name" />
              <Input required type='email' placeholder='college email' value={friend.email} onChange={e => setFriend({ ...friend, email: e.target.value })} aria-label="Friend's college email" />
            </div>
            <Button type='submit' variant='outline' className='w-full' disabled={busy}>
              <UserPlus /> Invite (simulated: they join and order)
            </Button>
          </form>
        </>
      )}

      <Dialog open={!!confirm} onOpenChange={o => !o && setConfirm(null)}>
        <DialogContent className='max-w-sm'>
          <DialogHeader>
            <DialogTitle>Order to save your week?</DialogTitle>
            <DialogDescription>
              {confirm?.item.name} from {confirm?.rest.name}, {rupees(confirm?.item.price)} plus taxes. This uses 1 Backlog. Demo: the cart is built through the
              Swiggy Food MCP, but nothing is actually ordered or charged.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant='outline' onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant='brand' onClick={order} disabled={busy}>
              {busy && <Loader2 className='animate-spin' />} Place order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function ProxyCard({ a, onPickPartner }: { a: any; onPickPartner: () => void }) {
  const p = a.proxy
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const use = async () => {
    setBusy(true)
    try {
      await api('/attendance/proxy', { method: 'POST' })
      toast.success(`Proxy used. ${p.partner.name} covered one order for you.`)
      setAsk(false)
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className='bg-card rounded-3xl border p-4'>
      <div className='flex items-start gap-3'>
        <span className='bg-accent text-primary grid size-10 shrink-0 place-items-center rounded-full'>
          <HandHeart className='size-5' />
        </span>
        <div className='min-w-0 flex-1'>
          <p className='font-bold'>Proxy</p>
          <p className='text-muted-foreground text-sm'>
            Once a week, borrow 1 order from your streak partner. It comes off their week.
          </p>
        </div>
      </div>
      <div className='bg-muted/60 mt-3 flex items-center gap-3 rounded-2xl p-3'>
        <Users className='text-muted-foreground size-4 shrink-0' />
        {p.partner ? (
          <p className='flex-1 text-sm'>
            Partner: <b>{p.partner.name}</b>
            {!p.partner.verified && <span className='text-muted-foreground'> (not verified yet)</span>}
            {p.partner_orders_this_week != null && (
              <span className='text-muted-foreground'> · {p.partner_orders_this_week} order{p.partner_orders_this_week === 1 ? '' : 's'} this week</span>
            )}
          </p>
        ) : (
          <p className='text-muted-foreground flex-1 text-sm'>No partner yet</p>
        )}
        <Button size='sm' variant='ghost' onClick={onPickPartner}>
          <ArrowLeftRight /> {p.partner ? 'Change' : 'Pick'}
        </Button>
      </div>
      {p.available ? (
        <Button variant='brand' className='mt-3 h-11 w-full' onClick={() => setAsk(true)}>
          Use Proxy this week
        </Button>
      ) : (
        <p className='text-muted-foreground mt-3 text-[13px]'>{p.used_this_week ? '✓ Used this week.' : p.reason}</p>
      )}
      <Dialog open={ask} onOpenChange={setAsk}>
        <DialogContent className='max-w-sm'>
          <DialogHeader>
            <DialogTitle>Borrow an order from {p.partner?.name}?</DialogTitle>
            <DialogDescription>
              {p.partner_would_drop_below_target
                ? `Heads up: ${p.partner?.name} has ${p.partner_orders_this_week} this week. Borrowing one drops them below ${a.target}, so they'd need another order before Sunday midnight.`
                : `${p.partner?.name} has ${p.partner_orders_this_week} orders this week and stays on target.`}{' '}
              You get one Proxy a week.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant='outline' onClick={() => setAsk(false)} disabled={busy}>
              Not now
            </Button>
            <Button variant='brand' onClick={use} disabled={busy}>
              {busy && <Loader2 className='animate-spin' />} Use Proxy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function PartnerSheet({ current, onClose }: { current: any; onClose: () => void }) {
  const list = useApi<any[]>('/attendance/partner-candidates')
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState({ name: '', email: '' })
  const choose = async (body: any) => {
    setBusy(true)
    try {
      await api('/attendance/partner', { method: 'POST', json: body })
      toast.success('Partner locked for 4 weeks')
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
          <SheetTitle>Pick a streak partner</SheetTitle>
          <SheetDescription>You can borrow from each other once a week. Partners are locked for 4 weeks.</SheetDescription>
        </SheetHeader>
        <div className='space-y-4 px-4 pb-6'>
          {list.loading && <LoadingBlock rows={2} />}
          <div className='space-y-2'>
            {list.data?.map(s => (
              <button
                key={s.id}
                type='button'
                disabled={busy || current?.id === s.id}
                onClick={() => choose({ partner_id: s.id })}
                className='hover:bg-muted flex w-full items-center gap-3 rounded-2xl border p-3 text-left disabled:opacity-60'
              >
                <span className='bg-accent text-primary grid size-9 place-items-center rounded-full font-bold'>{s.name[0]}</span>
                <span className='flex-1 font-semibold'>{s.name}</span>
                {current?.id === s.id ? <span className='text-muted-foreground text-xs'>Current</span> : <span className='text-primary text-sm font-bold'>Pick</span>}
              </button>
            ))}
            {list.data?.length === 0 && <p className='text-muted-foreground text-sm'>No verified students free right now.</p>}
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
            <Input required placeholder='Name' value={invite.name} onChange={e => setInvite({ ...invite, name: e.target.value })} aria-label='Name' />
            <Input required type='email' placeholder='College email' value={invite.email} onChange={e => setInvite({ ...invite, email: e.target.value })} aria-label='College email' />
            <Button type='submit' variant='outline' className='w-full' disabled={busy}>
              <UserPlus /> Invite as partner
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function BadgeLadder({ a }: { a: any }) {
  return (
    <section>
      <SectionTitle>Badges</SectionTitle>
      <div className='grid grid-cols-3 gap-2'>
        {a.badges.map((b: any) => {
          const held = b.held
          const current = a.badge?.key === b.key
          return (
            <div key={b.key} className={cn('bg-card flex flex-col items-center rounded-2xl border p-3 text-center', current && 'border-primary ring-primary/20 ring-2')}>
              <BadgeIcon badge={b.key} dim={!held} />
              <p className='mt-2 text-sm font-bold'>{b.name}</p>
              <p className='text-muted-foreground text-[11px]'>{b.weeks} weeks</p>
              <p className='mt-1.5 text-[11px] leading-snug font-semibold'>+{b.perk_pct}% off Mess Shield</p>
              <p className='text-muted-foreground text-[11px] leading-snug'>{b.bonus}</p>
              {b.extra_backlog && <p className='text-muted-foreground text-[11px] leading-snug'>First pick · 3 Backlogs</p>}
            </div>
          )
        })}
      </div>
      {a.next_badge && (
        <div className='mt-3'>
          <div className='bg-muted h-2 overflow-hidden rounded-full'>
            <div className='bg-primary h-full rounded-full transition-all' style={{ width: `${Math.min(100, (a.streak / a.next_badge.weeks) * 100)}%` }} />
          </div>
          <p className='text-muted-foreground mt-1.5 text-xs'>
            {a.streak} of {a.next_badge.weeks} weeks to {a.next_badge.name}
          </p>
        </div>
      )}
    </section>
  )
}

function Rewards({ rewards }: { rewards: any[] }) {
  if (!rewards.length) return null
  return (
    <section>
      <SectionTitle>Your rewards</SectionTitle>
      <div className='space-y-2'>
        {rewards.map((r: any) => (
          <div key={r.badge} className='bg-card flex items-center gap-3 rounded-2xl border p-3'>
            <Gift className='text-primary size-5 shrink-0' />
            <div className='min-w-0 flex-1'>
              <p className='text-sm font-semibold'>{r.label}</p>
              <p className='text-muted-foreground text-[11px]'>
                {r.channel === 'instamart' ? 'Instamart' : 'Dineout'} · earned {shortDate(r.granted_at)}
              </p>
            </div>
            <button
              type='button'
              onClick={() => navigator.clipboard?.writeText(r.code).then(() => toast.success('Code copied'))}
              className='bg-muted rounded-lg px-2 py-1 font-mono text-xs font-semibold'
              aria-label={`Copy code ${r.code}`}
            >
              {r.code}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}

function HowItWorks({ a }: { a: any }) {
  return (
    <section className='pb-2'>
      <details className='bg-card group rounded-2xl border px-4 py-3'>
        <summary className='cursor-pointer list-none text-sm font-semibold marker:hidden'>
          How Attendance works <span className='text-muted-foreground float-right transition-transform group-open:rotate-180'>⌄</span>
        </summary>
        <div className='text-muted-foreground mt-3 space-y-2 text-sm'>
          <p>Weeks run Monday to Sunday. Get {a.target} orders a week: any Swiggy order of {rupees(149)} or more, or a Mess Shield meal.</p>
          <p>
            <b className='text-foreground'>Proxy:</b> once a week, borrow 1 order from your locked partner. It&apos;s taken off their week.
          </p>
          <p>
            <b className='text-foreground'>Backlog:</b> missed a week? Within 7 days, order from a restaurant you&apos;ve never tried, or bring a friend who joins
            and orders. 2 per streak (3 at Gold).
          </p>
          <p>
            <b className='text-foreground'>Missed and not saved:</b> you drop one level. Gold goes back to 8 weeks, Silver to 4.
          </p>
          <p>Lunch can be changed until 9 pm the night before, dinner until 2 pm the same day. Times are campus time.</p>
        </div>
      </details>
      <p className='text-muted-foreground mt-2 text-[11px]'>Campus time now {time12(a.now)}.</p>
    </section>
  )
}
