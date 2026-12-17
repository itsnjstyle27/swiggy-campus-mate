'use client'

// How food looks everywhere in the app: a dish you can add, and a restaurant you can open.

import Link from 'next/link'

import { Minus, Plus, Star } from 'lucide-react'

import { Art, DishTile } from '@/components/app/art'
import { VegMark } from '@/components/app/meal-row'
import { dishArt, restaurantArt } from '@/lib/art'
import { MAX_QTY, useCart, type Dish } from '@/lib/cart'
import { rupees } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Stars({ value, small }: { value?: number | null; small?: boolean }) {
  if (!value) return null
  return (
    <span className={cn('bg-success inline-flex items-center gap-0.5 rounded-md font-bold text-white', small ? 'px-1 py-px text-[10.5px]' : 'px-1.5 py-0.5 text-xs')}>
      {value.toFixed(1)} <Star className={cn('fill-current', small ? 'size-2.5' : 'size-3')} strokeWidth={0} />
    </span>
  )
}

/** Swiggy's ADD button. It turns into a counter once the dish is in the cart. */
export function AddButton({ dish, tour, className }: { dish: Dish; tour?: string; className?: string }) {
  const cart = useCart()
  const n = cart.qty(dish.id)
  const box = cn('h-9 w-[92px] rounded-xl text-[14px] font-extrabold shadow-[0_4px_12px_-4px_#02060c40]', className)
  if (n === 0)
    return (
      <button type='button' data-tour={tour} onClick={() => cart.add(dish)} aria-label={`Add ${dish.name}`} className={cn(box, 'text-success bg-card border-success/25 border transition-transform active:scale-95')}>
        ADD
      </button>
    )
  return (
    <span className={cn(box, 'bg-success flex items-center justify-between text-white')}>
      <button type='button' onClick={() => cart.remove(dish.id)} aria-label={`Remove one ${dish.name}`} className='grid h-full w-8 place-items-center'>
        <Minus className='size-4' strokeWidth={3} />
      </button>
      <span className='tabular'>{n}</span>
      <button type='button' disabled={n >= MAX_QTY} onClick={() => cart.add(dish)} aria-label={`Add one more ${dish.name}`} className='grid h-full w-8 place-items-center disabled:opacity-40'>
        <Plus className='size-4' strokeWidth={3} />
      </button>
    </span>
  )
}

type Listed = Dish & { rating?: number | null; description?: string; bestseller?: boolean }

/** A dish on a menu or in search results: words on the left, picture and ADD on the right. */
export function DishCard({ dish, where, tour }: { dish: Listed; where?: boolean; tour?: string }) {
  return (
    <li className='flex items-start gap-4 py-5'>
      <div className='min-w-0 flex-1'>
        <p className='flex items-center gap-1.5'>
          <VegMark veg={dish.isVeg} />
          {dish.bestseller && <span className='text-primary text-[11.5px] font-bold'>Bestseller</span>}
        </p>
        <p className='mt-1 text-[16px] leading-snug font-bold'>{dish.name}</p>
        <p className='tabular mt-0.5 text-[15px] font-bold'>{rupees(dish.price)}</p>
        <p className='mt-1.5 flex items-center gap-1.5 text-xs'>
          <Stars value={dish.rating} small />
          {where && <span className='text-muted-foreground truncate font-semibold'>{dish.restaurantName}</span>}
        </p>
        {dish.description && <p className='text-muted-foreground mt-1.5 line-clamp-2 text-[13px] leading-snug'>{dish.description}</p>}
      </div>
      <div className='relative shrink-0 pb-4'>
        <DishTile name={dishArt(dish.id, dish.name)} size={128} className='rounded-[1.25rem]' />
        <AddButton dish={dish} tour={tour} className='absolute bottom-0 left-1/2 -translate-x-1/2' />
      </div>
    </li>
  )
}

export function RestaurantCard({ r }: { r: any }) {
  return (
    <Link href={`/app/restaurant/${r.id}`} data-tour={`rest-${r.id}`} className='flex gap-3.5 rounded-[1.25rem] py-1.5 transition-transform active:scale-[0.99]'>
      <span className='relative shrink-0'>
        <DishTile name={restaurantArt(r.id, `${r.cuisines?.join(' ')} ${r.name}`)} size={104} className='rounded-[1.25rem]' />
        {r.partner && <span className='absolute inset-x-1.5 -bottom-1 rounded-md bg-[#1e1f24] py-0.5 text-center text-[10px] font-extrabold text-white'>TIFFIN PARTNER</span>}
      </span>
      <span className='min-w-0 flex-1 py-1'>
        <span className='block truncate text-[16px] leading-tight font-extrabold tracking-tight'>{r.name}</span>
        <span className='mt-1 flex items-center gap-1.5 text-[13px] font-bold'>
          <Stars value={r.rating} small /> {r.eta_min && <span>{Math.round(r.eta_min)} mins</span>}
        </span>
        <span className='text-muted-foreground mt-1 block truncate text-[13px]'>{r.cuisines?.slice(0, 2).join(', ')}</span>
        <span className='text-muted-foreground block truncate text-[13px]'>
          {r.distance_km != null && `${r.distance_km} km`}
          {r.cost_for_two && `, ${r.cost_for_two}`}
        </span>
        {r.new_to_you && <span className='text-success mt-1 block text-[12px] font-bold'>New to you</span>}
      </span>
    </Link>
  )
}

export const MIND = [
  { label: 'Biryani', q: 'Biryani', art: 'biryani-chicken' },
  { label: 'Thali', q: 'Thali', art: 'thali' },
  { label: 'Dosa', q: 'Dosa', art: 'dosa' },
  { label: 'Pizza', q: 'Pizza', art: 'pizza' },
  { label: 'Rolls', q: 'Rolls', art: 'roll-chicken' },
  { label: 'Burger', q: 'Burger', art: 'burger' },
  { label: 'Momos', q: 'Momos', art: 'momos' },
  { label: 'Noodles', q: 'Noodles', art: 'noodles' },
  { label: 'Rajma', q: 'Rajma', art: 'rajma-chawal' },
  { label: 'Paratha', q: 'Paratha', art: 'paratha' },
  { label: 'Salads', q: 'Salad', art: 'salad' },
  { label: 'Desserts', q: 'Desserts', art: 'gulab-jamun' },
  { label: 'Chai', q: 'Chai', art: 'chai-samosa' },
  { label: 'Pav bhaji', q: 'Pav Bhaji', art: 'pav-bhaji' }
]

/** "What's on your mind": two rows of dishes that slide together. */
export function MindRow({ rows = 2, active }: { rows?: 1 | 2; active?: string | null }) {
  return (
    <div className={cn('no-scrollbar snap-row -mx-4 grid auto-cols-[78px] grid-flow-col gap-x-2 gap-y-3 overflow-x-auto px-4', rows === 2 && 'grid-rows-2')}>
      {MIND.map(m => {
        const on = active?.toLowerCase() === m.q.toLowerCase()
        return (
          <Link key={m.label} href={`/app/order?q=${encodeURIComponent(m.q)}`} aria-current={on || undefined} className='flex snap-start flex-col items-center gap-1 transition-transform active:scale-95'>
            <Art name={m.art} size={74} className={cn('rounded-full', on && 'ring-primary ring-2')} />
            <span className={cn('text-[12.5px] font-bold', on && 'text-primary')}>{m.label}</span>
          </Link>
        )
      })}
    </div>
  )
}
