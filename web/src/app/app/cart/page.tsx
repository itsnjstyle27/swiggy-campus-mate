'use client'

// The cart and the bill. Every line of the bill comes back from Swiggy's cart; the League adds its coupon
// and shows what this order will unlock before the student pays.

import { useEffect, useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { Check, ChevronRight, Loader2, MapPin, Minus, Plus } from 'lucide-react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'

import { Art, DishTile } from '@/components/app/art'
import { Confetti, EarnedList, markRewardsSeen, nextOrderWins, WeekDots, WinRow } from '@/components/app/league-bits'
import { VegMark } from '@/components/app/meal-row'
import { Dock, usePhone } from '@/components/app/phone'
import { Empty, LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { api, invalidate } from '@/lib/api'
import { dishArt, rewardArt } from '@/lib/art'
import { MAX_QTY, useCart } from '@/lib/cart'
import { rupees, weekLabel } from '@/lib/format'
import { startTracking } from '@/lib/tracking'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function CartPage() {
  const cart = useCart()
  const me = useApi<any>('/me')
  const league = useApi<any>('/league')
  const nearby = useApi<any>('/food/nearby')
  const [couponId, setCouponId] = useState<number | null>(null)
  const [useBacklog, setUseBacklog] = useState(true)
  const [bill, setBill] = useState<any>(null)
  const [billError, setBillError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const [done, setDone] = useState<any>(null)

  const a = league.data
  const place = nearby.data?.restaurants.find((r: any) => r.id === cart.restaurant?.id)
  const coupons: any[] = (a?.rewards ?? []).filter((r: any) => !r.used && (r.channel === 'food' || r.channel === 'food_free'))
  const canRevive = Boolean(a?.at_risk && a.backlogs.left > 0 && place?.new_to_you)
  const revive = canRevive && useBacklog
  const wins = nextOrderWins(a)
  const order = cart.restaurant && {
    restaurant_id: cart.restaurant.id,
    items: cart.lines.map(l => ({ menu_item_id: l.dish.id, quantity: l.qty })),
    ...(couponId ? { coupon_id: couponId } : {})
  }
  const request = order ? JSON.stringify(order) : null

  useEffect(() => {
    if (!request || done) return
    let live = true
    const t = setTimeout(() => {
      api<any>('/orders/quote', { method: 'POST', json: JSON.parse(request) })
        .then(b => live && (setBill(b), setBillError(null)))
        .catch(e => live && (setBill(null), setBillError(e.message)))
    }, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [request, done])

  const pay = async () => {
    if (!order) return
    setPaying(true)
    try {
      const [res] = await Promise.all([
        api<any>('/orders', { method: 'POST', json: { ...order, ...(revive ? { purpose: 'backlog' } : {}) } }),
        new Promise(ok => setTimeout(ok, 900)) // long enough to see that a payment happened
      ])
      startTracking({
        id: res.id,
        restaurantId: res.restaurant_id,
        restaurant: res.restaurant,
        items: cart.lines.map(l => ({ id: l.dish.id, name: l.dish.name, quantity: l.qty })),
        paid: res.to_pay,
        eta: Math.round(place?.eta_min ?? 25),
        placedAt: res.placed_at
      })
      // The next screen shows what was earned, so the same rewards shouldn't pop up again later.
      if (res.earned.length) await markRewardsSeen().catch(() => null)
      setDone({ ...res, revived_week: revive ? a.at_risk.week_start : null })
      cart.clear()
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setPaying(false)
    }
  }

  if (done) return <Placed res={done} />
  if (!cart.restaurant)
    return (
      <Empty
        art='bag'
        title='Your cart is empty'
        action={
          <Button variant='brand' className='h-11 rounded-xl px-6' render={<Link href='/app/order' />}>
            Find something good
          </Button>
        }
      >
        {a?.this_week?.needed > 0 ? `${a.this_week.needed} order${a.this_week.needed > 1 ? 's' : ''} to go this week.` : 'Your week is already done. Anything more builds your Run.'}
      </Empty>
    )

  return (
    <div className='space-y-4'>
      <section className='tile px-4 py-3.5'>
        <Link href={`/app/restaurant/${cart.restaurant.id}`} className='flex items-center justify-between gap-2'>
          <span className='text-[16px] font-extrabold tracking-tight'>{cart.restaurant.name}</span>
          <span className='text-primary flex shrink-0 items-center text-[13px] font-bold'>
            Add more <ChevronRight className='size-4' />
          </span>
        </Link>
        <ul className='mt-1 divide-y'>
          {cart.lines.map(l => (
            <li key={l.dish.id} className='flex items-center gap-3 py-2.5'>
              <DishTile name={dishArt(l.dish.id, l.dish.name)} size={52} className='rounded-xl' />
              <span className='min-w-0 flex-1'>
                <span className='flex items-start gap-1.5 text-[14px] leading-snug font-semibold'>
                  <span className='mt-0.5'>
                    <VegMark veg={l.dish.isVeg} />
                  </span>
                  {l.dish.name}
                </span>
                <span className='tabular text-muted-foreground text-[13px] font-semibold'>{rupees(l.dish.price * l.qty)}</span>
              </span>
              <span className='border-success/30 text-success flex h-8 items-center rounded-lg border'>
                <button type='button' aria-label={`Remove one ${l.dish.name}`} onClick={() => cart.remove(l.dish.id)} className='grid h-full w-7 place-items-center'>
                  <Minus className='size-3.5' strokeWidth={3} />
                </button>
                <span className='tabular w-4 text-center text-[13px] font-extrabold'>{l.qty}</span>
                <button type='button' aria-label={`Add one more ${l.dish.name}`} disabled={l.qty >= MAX_QTY} onClick={() => cart.add(l.dish)} className='grid h-full w-7 place-items-center disabled:opacity-40'>
                  <Plus className='size-3.5' strokeWidth={3} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        {me.data && (
          <p className='flex items-center gap-2 border-t pt-3 text-[13px]'>
            <MapPin className='text-primary size-4 shrink-0' />
            <span className='min-w-0 flex-1'>
              <b>
                {me.data.hostel_gate}, {me.data.hostel_name}
              </b>
            </span>
            {place?.eta_min && <b className='text-success shrink-0'>{Math.round(place.eta_min)} mins</b>}
          </p>
        )}
      </section>

      {canRevive ? (
        <label className='tile flex items-center gap-3 p-3' data-tour='backlog-on'>
          <Art name='flame' size={48} />
          <span className='min-w-0 flex-1'>
            <span className='block text-[14px] font-extrabold'>Revive last week with this order</span>
            <span className='text-muted-foreground block text-xs leading-snug'>
              Uses {a.backlogs.left === 1 ? 'your last Backlog' : `one of your ${a.backlogs.left} Backlogs`}. Your {a.at_risk.streak}-week streak{a.badge ? ` and ${a.badge.name} badge stay` : ' stays'}.
            </span>
          </span>
          <Switch checked={useBacklog} onCheckedChange={setUseBacklog} />
        </label>
      ) : (
        wins.length > 0 && (
          <section className='tile p-4' data-tour='unlocks'>
            <p className='text-[15px] font-extrabold'>This order unlocks</p>
            <div className='mt-2 space-y-1.5'>
              {wins.map(w => (
                <WinRow key={w.key} art={w.art} title={w.title} reward={w.reward} />
              ))}
            </div>
          </section>
        )
      )}

      {coupons.length > 0 && (
        <section>
          <h2 className='mb-2 text-[15px] font-extrabold'>Your League coupons</h2>
          <div className='no-scrollbar snap-row -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1' role='radiogroup' aria-label='Coupon'>
            {[...coupons]
              .sort((x, y) => y.value_rs - x.value_rs)
              .map((c, i) => {
                const on = c.id === couponId
                return (
                  <button
                    key={c.id}
                    type='button'
                    role='radio'
                    aria-checked={on}
                    data-tour={i === 0 ? 'coupon' : undefined}
                    onClick={() => setCouponId(on ? null : c.id)}
                    className={cn('tile flex w-[190px] shrink-0 snap-start items-center gap-2 p-2.5 text-left transition-shadow', on && 'ring-success ring-2')}
                  >
                    <Art name={rewardArt(c)} size={40} />
                    <span className='min-w-0 flex-1'>
                      <span className='block truncate text-[13.5px] font-extrabold'>{c.channel === 'food_free' ? 'Free order' : `${rupees(c.value_rs)} off`}</span>
                      <span className='text-muted-foreground block truncate text-[11.5px]'>{c.title}</span>
                    </span>
                    <span className={cn('text-[12px] font-extrabold', on ? 'text-success' : 'text-primary')}>{on ? <Check className='size-5' strokeWidth={3} /> : 'APPLY'}</span>
                  </button>
                )
              })}
          </div>
        </section>
      )}

      <section className='tile p-4'>
        <h2 className='text-[15px] font-extrabold'>Bill details</h2>
        {billError ? (
          <p className='text-destructive mt-2 text-sm'>{billError}</p>
        ) : !bill ? (
          <LoadingBlock rows={1} className='mt-3' />
        ) : (
          <dl className='mt-2.5 space-y-1.5 text-[14px]'>
            <Row k='Item total' v={rupees(bill.item_total)} />
            <Row k='Delivery to your gate' v={bill.delivery ? rupees(bill.delivery) : 'Free'} good={!bill.delivery} />
            <Row k='GST and charges' v={rupees(bill.taxes)} />
            {bill.coupon_rs > 0 && <Row k='League coupon' v={`-${rupees(bill.coupon_rs)}`} good />}
            <div className='flex items-baseline justify-between border-t border-dashed pt-2.5'>
              <dt className='font-extrabold'>To pay</dt>
              <dd className='tabular text-[20px] font-extrabold'>{rupees(bill.to_pay)}</dd>
            </div>
          </dl>
        )}
      </section>
      <p className='text-muted-foreground px-1 text-xs'>Prototype: Swiggy’s cart sets the price through MCP, but no order is placed and nothing is charged.</p>

      <Dock>
        <div className='flex items-center gap-3'>
          <span className='min-w-0 flex-1 pl-1'>
            <span className='text-muted-foreground block text-xs font-semibold'>Pay with</span>
            <span className='block text-[14px] font-extrabold'>UPI (simulated)</span>
          </span>
          <Button variant='brand' data-tour='pay' disabled={paying || !bill} onClick={pay} className='h-[52px] w-[208px] rounded-2xl text-[16px] font-extrabold'>
            {paying ? (
              <>
                <Loader2 className='animate-spin' /> Paying
              </>
            ) : (
              `Pay ${bill ? rupees(bill.to_pay) : ''}`
            )}
          </Button>
        </div>
      </Dock>
    </div>
  )
}

function Row({ k, v, good }: { k: string; v: string; good?: boolean }) {
  return (
    <div className='flex justify-between gap-3'>
      <dt className='text-muted-foreground'>{k}</dt>
      <dd className={cn('tabular font-semibold', good && 'text-success')}>{v}</dd>
    </div>
  )
}

/* ------------------------------------------------------------------ paid: what one order did */

function Placed({ res }: { res: any }) {
  const { screen } = usePhone()
  const router = useRouter()
  const a = res.attendance
  const title = res.revived_week ? 'Your week is revived' : res.week_completed ? `Streak week ${a.streak} is done` : 'Order placed'
  const badge = res.earned.find((r: any) => r.kind === 'badge')
  const total = res.earned.reduce((s: number, r: any) => s + r.value_rs, 0)
  if (!screen) return null
  return createPortal(
    <div className='bg-primary absolute inset-0 z-40 flex flex-col overflow-y-auto text-white' role='status'>
      <Confetti pieces={res.earned.length || res.revived_week ? 60 : 24} />
      <div className='relative flex flex-1 flex-col items-center justify-center px-5 pt-12 pb-5'>
        <span className='pop-in grid size-[176px] place-items-center rounded-full bg-[#fff4ec] shadow-[0_0_0_14px_rgb(255_255_255/0.16)]'>
          <Art name={badge ? `medal-${badge.badge}` : 'flame'} size={150} eager />
        </span>
        <h1 className='mt-7 text-center text-[30px] leading-[1.05] font-extrabold tracking-tight'>{title}</h1>
        <p className='mt-2 text-center text-[14px] text-white/90'>
          {res.restaurant} has your order.{res.revived_week ? ` The week of ${weekLabel(res.revived_week)} counts again.` : ''}
        </p>

        <div className='mt-5 flex items-center gap-8 text-[13px] font-bold'>
          <span className='flex flex-col items-center gap-2'>
            <WeekDots orders={a.this_week.orders} target={a.target} light /> This week
          </span>
          <span className='h-10 w-px bg-white/30' />
          <span className='flex flex-col items-center gap-2'>
            <span className='tabular text-[34px] leading-9 font-extrabold'>{a.run.days}</span> day{a.run.days === 1 ? '' : 's'} in a row
          </span>
        </div>

        {res.earned.length > 0 && (
          <section className='text-foreground bg-card mt-6 w-full rounded-3xl p-4' data-tour='earned'>
            <p className='flex items-baseline justify-between text-[15px] font-extrabold'>
              You earned <span className='tabular text-success text-[20px]'>{rupees(total)}</span>
            </p>
            <EarnedList rewards={res.earned} />
          </section>
        )}
      </div>
      <div className='relative grid grid-cols-2 gap-2.5 px-4 pb-5'>
        <button type='button' onClick={() => router.push('/app/rewards')} data-tour='see-rewards' className='h-[52px] rounded-2xl bg-white/18 text-[15px] font-extrabold hover:bg-white/25'>
          See rewards
        </button>
        <button type='button' onClick={() => router.push('/app/track')} data-tour='track' className='text-primary h-[52px] rounded-2xl bg-white text-[15px] font-extrabold'>
          Track order
        </button>
      </div>
    </div>,
    screen
  )
}
