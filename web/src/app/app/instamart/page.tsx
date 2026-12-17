'use client'

// Instamart stays as Swiggy has it. The League adds one thing: Bronze and Silver coupons, shown where they're spent.

import { useMemo, useState } from 'react'

import { ChevronRight, Minus, Plus, Search, Zap } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { Dock } from '@/components/app/phone'
import { RewardStrip } from '@/components/app/promo'
import { Empty, ErrorBlock, LoadingBlock } from '@/components/app/states'
import { instamartArt } from '@/lib/art'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const CATS = [
  { key: 'All', art: 'bag' },
  { key: 'Late-night', art: 'im-noodles' },
  { key: 'Exam week', art: 'im-notebook' },
  { key: 'Breakfast', art: 'im-poha' },
  { key: 'Drinks', art: 'im-latte' },
  { key: 'Fresh', art: 'im-bananas' },
  { key: 'Hostel room', art: 'im-sachets' }
]

export default function Instamart() {
  const att = useApi<any>('/league')
  const products = useApi<any>('/instamart/products')
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})

  const all: any[] = useMemo(() => products.data?.items ?? [], [products.data])
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter(p => (cat === 'All' || p.category === cat) && (!needle || p.name.toLowerCase().includes(needle)))
  }, [all, cat, q])
  const picked = all.filter(p => cart[p.id])
  const count = picked.reduce((s, p) => s + cart[p.id], 0)
  const total = picked.reduce((s, p) => s + cart[p.id] * p.price, 0)
  const bump = (id: string, d: number) => setCart(c => ({ ...c, [id]: Math.max(0, Math.min(9, (c[id] ?? 0) + d)) }))

  return (
    <div className='space-y-5'>
      <section className='promo-rings relative -mx-4 -mt-4 overflow-hidden rounded-b-[1.75rem] bg-[#6d28d9] px-4 pt-4 pb-4 text-white'>
        <div className='relative z-10 flex items-center'>
          <div className='flex-1'>
            <h1 className='text-[26px] leading-tight font-extrabold tracking-tight'>Instamart</h1>
            <p className='mt-0.5 flex items-center gap-1 text-[14px] font-bold text-white/90'>
              <Zap className='size-4 fill-current' strokeWidth={0} /> 12 minutes to your gate
            </p>
          </div>
          <span className='flex'>
            <Art name='im-chips' size={82} eager className='-mr-7 -rotate-6' />
            <Art name='im-latte' size={92} eager className='-mr-1' />
          </span>
        </div>
        <div className='relative z-10 mt-2'>
          <Search className='absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-[#6d28d9]' strokeWidth={2.6} />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder='Search for noodles'
            aria-label='Search Instamart'
            maxLength={60}
            className='bg-card text-foreground placeholder:text-muted-foreground h-12 w-full rounded-2xl pr-3 pl-10 text-[15px] font-medium outline-none focus-visible:ring-4 focus-visible:ring-white/50'
          />
        </div>
      </section>

      <RewardStrip a={att.data} channel='instamart' />

      <div className='no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4' role='radiogroup' aria-label='Category'>
        {CATS.map(c => {
          const on = cat === c.key
          return (
            <button key={c.key} type='button' role='radio' aria-checked={on} onClick={() => setCat(c.key)} className='flex w-[72px] shrink-0 flex-col items-center gap-1'>
              <span className={cn('dish-tile-im grid size-[62px] place-items-center rounded-2xl ring-2 transition', on ? 'ring-[#7c3aed]' : 'ring-transparent')}>
                <Art name={c.art} size={52} />
              </span>
              <span className={cn('text-center text-[11.5px] leading-tight font-bold', on && 'text-[#7c3aed] dark:text-[#b794f6]')}>{c.key}</span>
            </button>
          )
        })}
      </div>

      {products.error ? (
        <ErrorBlock message={products.error.message} onRetry={products.reload} />
      ) : !products.data ? (
        <LoadingBlock rows={3} />
      ) : items.length === 0 ? (
        <Empty art='im-chips' title={`Nothing for “${q}”`}>
          Try noodles, coffee or bananas.
        </Empty>
      ) : (
        <ul className='grid grid-cols-2 gap-3'>
          {items.map(p => {
            const n = cart[p.id] ?? 0
            return (
              <li key={p.id} className='tile flex flex-col p-2.5'>
                <span className='dish-tile-im relative grid h-[124px] place-items-center rounded-2xl'>
                  <Art name={instamartArt(p.id)} size={112} />
                </span>
                <p className='mt-2.5 line-clamp-2 px-0.5 text-[14px] leading-snug font-bold'>{p.name}</p>
                <p className='text-muted-foreground px-0.5 text-xs'>{p.unit}</p>
                <div className='mt-auto flex items-center justify-between pt-2.5 pl-0.5'>
                  <span className='tabular text-[15px] font-extrabold'>{rupees(p.price)}</span>
                  {n === 0 ? (
                    <button type='button' onClick={() => bump(p.id, 1)} aria-label={`Add ${p.name}`} className='rounded-xl border border-[#7c3aed]/40 px-4 py-1.5 text-[13px] font-extrabold text-[#7c3aed] dark:text-[#b794f6]'>
                      ADD
                    </button>
                  ) : (
                    <span className='flex h-8 items-center rounded-xl bg-[#6d28d9] text-white'>
                      <button type='button' className='grid h-full w-7 place-items-center' onClick={() => bump(p.id, -1)} aria-label={`Remove one ${p.name}`}>
                        <Minus className='size-3.5' strokeWidth={3} />
                      </button>
                      <span className='tabular w-4 text-center text-[13px] font-extrabold'>{n}</span>
                      <button type='button' className='grid h-full w-7 place-items-center' onClick={() => bump(p.id, 1)} aria-label={`Add one more ${p.name}`}>
                        <Plus className='size-3.5' strokeWidth={3} />
                      </button>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <p className='text-muted-foreground text-center text-[11px]'>Sample products from the simulated Instamart MCP server.</p>

      {count > 0 && (
        <Dock>
          <button
            type='button'
            onClick={() => toast('Instamart checkout isn’t part of this prototype', { description: 'Your badge coupon would be applied here.' })}
            className='rise-in flex w-full items-center gap-3 rounded-2xl bg-[#6d28d9] p-2 pr-3.5 text-left text-white'
          >
            <span className='flex -space-x-5'>
              {picked.slice(0, 2).map(p => (
                <span key={p.id} className='dish-tile-im grid size-[42px] place-items-center rounded-xl'>
                  <Art name={instamartArt(p.id)} size={38} />
                </span>
              ))}
            </span>
            <span className='tabular flex-1 text-[14px] font-extrabold'>
              {count} item{count > 1 ? 's' : ''}, {rupees(total)}
            </span>
            <span className='flex items-center text-[14px] font-extrabold'>
              View cart <ChevronRight className='size-4' strokeWidth={3} />
            </span>
          </button>
        </Dock>
      )}
    </div>
  )
}
