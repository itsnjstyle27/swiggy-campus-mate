'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'

import Link from 'next/link'

import { ArrowRight, Loader2, Minus, PartyPopper, Plus, Search, ShieldCheck, ShoppingBag } from 'lucide-react'
import { toast } from 'sonner'

import { VegMark } from '@/components/app/meal-row'
import { CountsTag, NewTag, StreakNudge } from '@/components/app/promo'
import { Empty, ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { api, ApiError, invalidate } from '@/lib/api'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const QUICK = ['Biryani', 'Thali', 'Rolls', 'Pizza', 'Dosa', 'Noodles', 'Burger', 'Rajma']
const MIN = 149

type Item = { menu_item_id: string; name: string; price: number; isVeg: boolean; restaurant_id: string; restaurant_name: string; rating?: number; description?: string; isBestseller?: boolean }
type Line = { item: Item; qty: number }

export default function OrderPage() {
  const [q, setQ] = useState('')
  const [query, setQuery] = useState<string | null>(null) // set on mount, so a search from Home costs one call
  const [vegPick, setVeg] = useState<boolean | null>(null) // null: follow the student's veg preference
  const [results, setResults] = useState<Item[] | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [cart, setCart] = useState<Line[]>([])
  const [replace, setReplace] = useState<Item | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [done, setDone] = useState<any>(null)
  const me = useApi<any>('/me')
  const att = useApi<any>('/attendance')
  const week = useApi<any>('/mess-shield/week?which=this')
  const flagged = week.data?.flagged?.length ?? 0
  const veg = vegPick ?? Boolean(me.data?.veg)
  const meReady = Boolean(me.data)
  useEffect(() => {
    const fromHome = new URLSearchParams(window.location.search).get('q')
    setQuery(fromHome ? fromHome.slice(0, 60) : 'Biryani')
  }, [])

  useEffect(() => {
    if (query === null || !meReady) return
    let live = true
    setResults(null)
    setError(null)
    api<any>(`/food/search?q=${encodeURIComponent(query)}&veg=${veg}`)
      .then(d => live && setResults(d.items))
      .catch(e => live && setError(e))
    return () => {
      live = false
    }
  }, [query, veg, meReady])

  const total = useMemo(() => cart.reduce((s, l) => s + l.item.price * l.qty, 0), [cart])
  const restaurant = cart[0]?.item.restaurant_name

  const add = (it: Item, force = false) => {
    if (cart.length && cart[0].item.restaurant_id !== it.restaurant_id && !force) return setReplace(it)
    setCart(c => {
      const base = force ? [] : c
      const found = base.find(l => l.item.menu_item_id === it.menu_item_id)
      if (found) return base.map(l => (l === found ? { ...l, qty: Math.min(5, l.qty + 1) } : l))
      return [...base, { item: it, qty: 1 }]
    })
  }
  const dec = (id: string) => setCart(c => c.map(l => (l.item.menu_item_id === id ? { ...l, qty: l.qty - 1 } : l)).filter(l => l.qty > 0))
  const qtyOf = (id: string) => cart.find(l => l.item.menu_item_id === id)?.qty ?? 0

  const place = async () => {
    setPlacing(true)
    try {
      const res = await api<any>('/orders', {
        method: 'POST',
        json: { restaurant_id: cart[0].item.restaurant_id, items: cart.map(l => ({ menu_item_id: l.item.menu_item_id, quantity: l.qty })) }
      })
      setDone(res)
      setCart([])
      setCheckout(false)
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className='space-y-4 pb-24'>
      <h1 className='sr-only'>Food</h1>
      <StreakNudge a={att.data} />
      <form
        onSubmit={e => {
          e.preventDefault()
          if (q.trim()) setQuery(q.trim())
        }}
        className='relative'
      >
        <Search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder='Search dishes or restaurants' className='h-11 rounded-xl pl-9' aria-label='Search food' maxLength={60} />
      </form>
      <div className='no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4'>
        {QUICK.map(x => (
          <button
            key={x}
            type='button'
            onClick={() => {
              setQ('')
              setQuery(x)
            }}
            className={cn('shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold', query === x && 'border-primary bg-accent text-primary')}
          >
            {x}
          </button>
        ))}
      </div>
      <label className='flex items-center gap-2 text-sm font-semibold'>
        <Switch checked={veg} onCheckedChange={setVeg} /> Veg only
      </label>

      {error ? (
        <ErrorBlock message={error.message} />
      ) : !results ? (
        <LoadingBlock rows={4} />
      ) : results.length === 0 ? (
        <Empty icon={<Search />} title={`Nothing for “${query}”`}>Try another dish, like thali or rolls.</Empty>
      ) : (
        <ul className='space-y-2'>
          {results.map((it, idx) => {
            const n = qtyOf(it.menu_item_id)
            return (
              <Fragment key={it.menu_item_id}>
              {idx === 3 && <ShieldInline flagged={flagged} />}
              <li className='bg-card flex items-start gap-3 rounded-2xl border p-3'>
                <div className='min-w-0 flex-1'>
                  <p className='flex items-center gap-1.5 text-[14px] font-semibold'>
                    <VegMark veg={it.isVeg} /> <span className='truncate'>{it.name}</span>
                  </p>
                  <p className='text-muted-foreground truncate text-xs'>
                    {it.restaurant_name}
                    {it.rating ? ` · ★ ${it.rating}` : ''}
                    {it.isBestseller ? ' · Bestseller' : ''}
                  </p>
                  {it.description && <p className='text-muted-foreground mt-0.5 line-clamp-1 text-xs'>{it.description}</p>}
                  <p className='mt-1 flex items-center gap-2'>
                    <span className='tabular text-sm font-bold'>{rupees(it.price)}</span>
                    {it.price >= MIN && <CountsTag />}
                  </p>
                </div>
                {n === 0 ? (
                  <Button size='sm' variant='outline' className='text-success border-success/40 font-bold' onClick={() => add(it)}>
                    ADD
                  </Button>
                ) : (
                  <div className='border-success/40 text-success flex items-center rounded-lg border'>
                    <button type='button' className='p-1.5' onClick={() => dec(it.menu_item_id)} aria-label={`Remove one ${it.name}`}>
                      <Minus className='size-4' />
                    </button>
                    <span className='tabular w-5 text-center text-sm font-bold'>{n}</span>
                    <button type='button' className='p-1.5' onClick={() => add(it)} aria-label={`Add one more ${it.name}`}>
                      <Plus className='size-4' />
                    </button>
                  </div>
                )}
              </li>
              </Fragment>
            )
          })}
        </ul>
      )}

      {cart.length > 0 && (
        <div className='fixed inset-x-0 bottom-[76px] z-30 mx-auto max-w-[440px] px-4 lg:absolute'>
          <button
            type='button'
            onClick={() => setCheckout(true)}
            className='bg-success text-success-foreground flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left shadow-lg'
          >
            <ShoppingBag className='size-5' />
            <span className='flex-1'>
              <span className='block text-sm font-bold'>
                {cart.reduce((s, l) => s + l.qty, 0)} item{cart.length > 1 || cart[0].qty > 1 ? 's' : ''} · {rupees(total)}
              </span>
              <span className='block text-[11px] opacity-90'>
                {total >= MIN ? 'Counts toward Attendance' : `Add ${rupees(MIN - total)} more to count`} · {restaurant}
              </span>
            </span>
            <span className='text-sm font-bold'>View cart</span>
          </button>
        </div>
      )}

      <Dialog open={!!replace} onOpenChange={o => !o && setReplace(null)}>
        <DialogContent className='max-w-sm'>
          <DialogHeader>
            <DialogTitle>Start a new cart?</DialogTitle>
            <DialogDescription>
              Your cart has dishes from {restaurant}. A cart can only hold one restaurant. Replace it with {replace?.name}?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant='outline' onClick={() => setReplace(null)}>
              Keep cart
            </Button>
            <Button
              onClick={() => {
                if (replace) add(replace, true)
                setReplace(null)
              }}
            >
              Replace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={checkout} onOpenChange={o => !placing && setCheckout(o)}>
        <DialogContent className='max-w-sm'>
          <DialogHeader>
            <DialogTitle>{restaurant}</DialogTitle>
            <DialogDescription>Delivered to your hostel gate.</DialogDescription>
          </DialogHeader>
          <ul className='space-y-1.5 text-sm'>
            {cart.map(l => (
              <li key={l.item.menu_item_id} className='flex justify-between gap-3'>
                <span>
                  {l.qty} × {l.item.name}
                </span>
                <span className='tabular'>{rupees(l.item.price * l.qty)}</span>
              </li>
            ))}
            <li className='flex justify-between border-t pt-1.5 font-bold'>
              <span>Item total</span>
              <span className='tabular'>{rupees(total)}</span>
            </li>
          </ul>
          <p className='text-muted-foreground text-xs'>
            Taxes and delivery are added when Swiggy builds the cart; the ₹149 rule uses the item total. Prototype: the cart is built with Swiggy Food MCP calls, but no order is placed and
            nothing is charged.
          </p>
          <DialogFooter>
            <Button variant='brand' className='h-11 w-full' onClick={place} disabled={placing}>
              {placing && <Loader2 className='animate-spin' />} Place order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!done} onOpenChange={o => !o && setDone(null)}>
        <DialogContent className='max-w-sm text-center'>
          <PartyPopper className='text-primary mx-auto size-10' />
          <DialogHeader>
            <DialogTitle className='text-center'>Order placed</DialogTitle>
            <DialogDescription className='text-center'>
              {done?.restaurant} · {rupees(done?.to_pay)} incl. taxes and delivery ({done?.estimated ? 'estimated from saved prices while Swiggy is busy' : 'simulated'}).{' '}
              {done?.counts
                ? done?.attendance?.this_week?.needed === 0
                  ? 'This week is now counted!'
                  : `Counted. ${done?.attendance?.this_week?.needed} more to go this week.`
                : `Under ${rupees(MIN)}, so it doesn't count toward Attendance.`}
            </DialogDescription>
          </DialogHeader>
          <Button onClick={() => setDone(null)}>Done</Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Mess Shield, offered inside Food results the way Swiggy places an offer card between dishes. */
function ShieldInline({ flagged }: { flagged: number }) {
  return (
    <li>
      <Link href='/app/mess-shield' className='flex items-center gap-3 rounded-2xl bg-[#1e1f24] p-3.5 text-white'>
        <span className='bg-primary grid size-11 shrink-0 place-items-center rounded-xl'>
          <ShieldCheck className='size-6' />
        </span>
        <span className='min-w-0 flex-1'>
          <span className='flex items-center gap-1.5 text-[14px] font-extrabold'>
            Mess Shield <NewTag />
          </span>
          <span className='block text-[12px] leading-snug text-white/80'>
            {flagged > 0
              ? `${flagged} mess meal${flagged > 1 ? 's' : ''} this week look skippable. Swap them for ₹99–149 dishes at your gate.`
              : 'Book ₹99–149 meals for the mess meals you skip. Dropped at your hostel gate.'}
          </span>
        </span>
        <ArrowRight className='size-4 shrink-0' />
      </Link>
    </li>
  )
}
