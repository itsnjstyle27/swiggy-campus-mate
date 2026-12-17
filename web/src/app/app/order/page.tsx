'use client'

// Food: the restaurants around campus, or dishes for a search. Both come from Swiggy Food MCP.

import { Suspense, useEffect, useState } from 'react'

import { useRouter, useSearchParams } from 'next/navigation'

import { Search, X } from 'lucide-react'

import { DishCard, MindRow, RestaurantCard } from '@/components/app/food-bits'
import { NextOrderNudge } from '@/components/app/promo'
import { Empty, ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Switch } from '@/components/ui/switch'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const SORTS = [
  { key: 'near', label: 'Nearest' },
  { key: 'top', label: 'Top rated' },
  { key: 'fast', label: 'Fastest' },
  { key: 'new', label: 'New to you' },
  { key: 'partner', label: 'Tiffin partners' }
]

export default function FoodPage() {
  return (
    <Suspense fallback={<LoadingBlock rows={4} />}>
      <Food />
    </Suspense>
  )
}

function Food() {
  const router = useRouter()
  const query = (useSearchParams().get('q') ?? '').slice(0, 60)
  const [text, setText] = useState(query)
  const [vegPick, setVeg] = useState<boolean | null>(null) // null: follow the student's own preference
  const me = useApi<any>('/me')
  const league = useApi<any>('/league')
  const veg = vegPick ?? Boolean(me.data?.veg)
  useEffect(() => setText(query), [query])

  return (
    <div className='space-y-5'>
      <h1 className='sr-only'>Food</h1>
      <div className='flex items-center gap-3'>
        <form
          role='search'
          onSubmit={e => {
            e.preventDefault()
            router.push(text.trim() ? `/app/order?q=${encodeURIComponent(text.trim())}` : '/app/order')
          }}
          className='relative min-w-0 flex-1'
        >
          <Search className='text-primary absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2' strokeWidth={2.6} />
          <input
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder='Search dishes'
            aria-label='Search food'
            maxLength={60}
            className='tile placeholder:text-muted-foreground focus-visible:ring-primary/30 h-12 w-full pr-10 pl-10 text-[15px] font-medium outline-none focus-visible:ring-4'
          />
          {(text || query) && (
            <button
              type='button'
              aria-label='Clear search'
              onClick={() => {
                setText('')
                if (query) router.push('/app/order')
              }}
              className='text-muted-foreground absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center'
            >
              <X className='size-4' strokeWidth={2.6} />
            </button>
          )}
        </form>
        <label className='text-success flex shrink-0 flex-col items-center gap-1 text-[10.5px] font-extrabold'>
          VEG
          <Switch checked={veg} onCheckedChange={setVeg} aria-label='Veg only' className='data-checked:bg-success' />
        </label>
      </div>
      {!query && <NextOrderNudge a={league.data} />}
      <MindRow rows={1} active={query} />
      {query ? me.data && <Dishes key={`${query}-${veg}`} q={query} veg={veg} /> : <Places veg={veg} />}
    </div>
  )
}

function Dishes({ q, veg }: { q: string; veg: boolean }) {
  const found = useApi<any>(`/food/search?q=${encodeURIComponent(q)}&veg=${veg}`)
  if (found.error) return <ErrorBlock message={found.error.message} onRetry={found.reload} />
  if (!found.data) return <LoadingBlock rows={4} />
  const items: any[] = found.data.items
  if (!items.length)
    return (
      <Empty art='thali' title={`Nothing for “${q}”`}>
        {veg ? 'Turn off Veg to see more, or try a thali.' : 'Try a thali, a roll or a dosa.'}
      </Empty>
    )
  return (
    <section>
      <SectionTitle>
        {items.length} dish{items.length > 1 ? 'es' : ''} for “{q}”
      </SectionTitle>
      <ul className='divide-y'>
        {items.map(i => (
          <DishCard
            key={i.menu_item_id}
            where
            dish={{ id: i.menu_item_id, name: i.name, price: i.price, isVeg: i.isVeg, restaurantId: i.restaurant_id, restaurantName: i.restaurant_name, rating: i.rating, description: i.description, bestseller: i.isBestseller }}
          />
        ))}
      </ul>
    </section>
  )
}

function Places({ veg }: { veg: boolean }) {
  const nearby = useApi<any>('/food/nearby')
  const [sort, setSort] = useState('near')
  if (nearby.error) return <ErrorBlock message={nearby.error.message} onRetry={nearby.reload} />
  if (!nearby.data) return <LoadingBlock rows={4} />
  const num = (x: any, worst: number) => (typeof x === 'number' ? x : worst)
  const list = [...nearby.data.restaurants]
    .filter((r: any) => (!veg || r.veg) && (sort !== 'new' || r.new_to_you) && (sort !== 'partner' || r.partner))
    .sort((a: any, b: any) =>
      sort === 'top' ? num(b.rating, 0) - num(a.rating, 0) : sort === 'fast' ? num(a.eta_min, 999) - num(b.eta_min, 999) : num(a.distance_km, 99) - num(b.distance_km, 99)
    )
  return (
    <section>
      <SectionTitle>
        {list.length} {veg ? 'pure veg ' : ''}restaurant{list.length === 1 ? '' : 's'} near campus
      </SectionTitle>
      <div className='no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 py-0.5' role='radiogroup' aria-label='Sort restaurants'>
        {SORTS.map(s => (
          <button
            key={s.key}
            type='button'
            role='radio'
            aria-checked={sort === s.key}
            onClick={() => setSort(s.key)}
            className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition-colors', sort === s.key ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted')}
          >
            {s.label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty art='bag' title='Nothing here'>
          {sort === 'new' ? 'You have tried every restaurant near campus.' : 'Try another filter.'}
        </Empty>
      ) : (
        <div className='space-y-4'>
          {list.map((r: any) => (
            <RestaurantCard key={r.id} r={r} />
          ))}
        </div>
      )}
    </section>
  )
}
