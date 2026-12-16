'use client'

// Instamart stays as Swiggy has it. Campus adds one thing: the Bronze badge's coupon, shown where it's spent.

import { useMemo, useState } from 'react'

import { Clock, Coffee, Cookie, Minus, Moon, NotebookPen, Plus, Search, ShoppingBasket, Sun, Sparkles, Apple, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'

import { RewardStrip } from '@/components/app/promo'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const CATS: { key: string; icon: LucideIcon; tint: string }[] = [
  { key: 'All', icon: ShoppingBasket, tint: 'bg-[#f3eefe] text-[#7c3aed]' },
  { key: 'Late-night', icon: Moon, tint: 'bg-[#eef0fb] text-[#4338ca]' },
  { key: 'Exam week', icon: NotebookPen, tint: 'bg-[#fff1e8] text-[#c2410c]' },
  { key: 'Breakfast', icon: Sun, tint: 'bg-[#fef7e0] text-[#a16207]' },
  { key: 'Drinks', icon: Coffee, tint: 'bg-[#f6efe9] text-[#7c4a2d]' },
  { key: 'Fresh', icon: Apple, tint: 'bg-[#ecf8f1] text-[#047857]' },
  { key: 'Hostel room', icon: Sparkles, tint: 'bg-[#eaf4ff] text-[#1d4ed8]' }
]
const ICON_BY_CAT: Record<string, LucideIcon> = Object.fromEntries(CATS.map(c => [c.key, c.icon]))
const TINT_BY_CAT: Record<string, string> = Object.fromEntries(CATS.map(c => [c.key, c.tint]))

export default function Instamart() {
  const att = useApi<any>('/attendance')
  const products = useApi<any>('/instamart/products')
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})

  const items = useMemo(() => {
    const all: any[] = products.data?.items ?? []
    const needle = q.trim().toLowerCase()
    return all.filter(p => (cat === 'All' || p.category === cat) && (!needle || p.name.toLowerCase().includes(needle)))
  }, [products.data, cat, q])
  const count = Object.values(cart).reduce((s, n) => s + n, 0)
  const total = (products.data?.items ?? []).reduce((s: number, p: any) => s + (cart[p.id] ?? 0) * p.price, 0)
  const bump = (id: string, d: number) => setCart(c => ({ ...c, [id]: Math.max(0, Math.min(9, (c[id] ?? 0) + d)) }))

  return (
    <div className='space-y-4 pb-24'>
      <header className='flex items-end justify-between'>
        <div>
          <h1 className='text-2xl font-extrabold tracking-tight text-[#7c3aed]'>Instamart</h1>
          <p className='text-muted-foreground flex items-center gap-1 text-sm'>
            <Clock className='size-3.5' /> 12 minutes to your hostel gate
          </p>
        </div>
        <Cookie className='size-9 text-[#7c3aed]/70' strokeWidth={1.6} />
      </header>

      <RewardStrip a={att.data} channel='instamart' />

      <div className='relative'>
        <Search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder='Search for “maggi”'
          aria-label='Search Instamart'
          maxLength={60}
          className='bg-card focus-visible:ring-primary/30 h-11 w-full rounded-xl border pr-3 pl-9 text-sm outline-none focus-visible:ring-4'
        />
      </div>

      <div className='no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4'>
        {CATS.map(c => (
          <button key={c.key} type='button' onClick={() => setCat(c.key)} className='flex w-[68px] shrink-0 flex-col items-center gap-1'>
            <span className={cn('grid size-14 place-items-center rounded-2xl ring-2 transition', c.tint, cat === c.key ? 'ring-[#7c3aed]' : 'ring-transparent')}>
              <c.icon className='size-6' strokeWidth={1.8} />
            </span>
            <span className={cn('text-center text-[11px] leading-tight font-semibold', cat === c.key && 'text-[#7c3aed]')}>{c.key}</span>
          </button>
        ))}
      </div>

      {products.error ? (
        <ErrorBlock message={products.error.message} onRetry={products.reload} />
      ) : !products.data ? (
        <LoadingBlock rows={3} />
      ) : (
        <ul className='grid grid-cols-2 gap-2.5'>
          {items.map(p => {
            const Icon = ICON_BY_CAT[p.category] ?? ShoppingBasket
            const n = cart[p.id] ?? 0
            return (
              <li key={p.id} className='bg-card flex flex-col rounded-2xl border p-2.5'>
                <span className={cn('grid aspect-[4/3] place-items-center rounded-xl', TINT_BY_CAT[p.category] ?? 'bg-muted')}>
                  <Icon className='size-9' strokeWidth={1.5} />
                </span>
                <p className='mt-2 line-clamp-2 text-[13px] leading-snug font-semibold'>{p.name}</p>
                <p className='text-muted-foreground text-[11.5px]'>{p.unit}</p>
                <div className='mt-auto flex items-center justify-between pt-2'>
                  <span className='tabular text-sm font-bold'>{rupees(p.price)}</span>
                  {n === 0 ? (
                    <button type='button' onClick={() => bump(p.id, 1)} className='rounded-lg border border-[#7c3aed]/40 px-3 py-1 text-xs font-extrabold text-[#7c3aed]'>
                      ADD
                    </button>
                  ) : (
                    <span className='flex items-center rounded-lg bg-[#7c3aed] text-white'>
                      <button type='button' className='p-1' onClick={() => bump(p.id, -1)} aria-label={`Remove one ${p.name}`}>
                        <Minus className='size-3.5' />
                      </button>
                      <span className='tabular w-4 text-center text-xs font-bold'>{n}</span>
                      <button type='button' className='p-1' onClick={() => bump(p.id, 1)} aria-label={`Add one more ${p.name}`}>
                        <Plus className='size-3.5' />
                      </button>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <p className='text-muted-foreground text-center text-[11px]'>Sample products. This prototype spends its Swiggy calls on Food, where Campus lives.</p>

      {count > 0 && (
        <div className='fixed inset-x-0 bottom-[76px] z-30 mx-auto max-w-[440px] px-4 lg:absolute'>
          <button
            type='button'
            onClick={() => toast('Instamart checkout isn’t part of this prototype', { description: 'Your Bronze coupon would apply here automatically.' })}
            className='flex w-full items-center gap-3 rounded-2xl bg-[#7c3aed] px-4 py-3 text-left text-white shadow-lg'
          >
            <ShoppingBasket className='size-5' />
            <span className='flex-1 text-sm font-bold'>
              {count} item{count > 1 ? 's' : ''} · {rupees(total)}
            </span>
            <span className='text-sm font-bold'>View cart</span>
          </button>
        </div>
      )}
    </div>
  )
}
