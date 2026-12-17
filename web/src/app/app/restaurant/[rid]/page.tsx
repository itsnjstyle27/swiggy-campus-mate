'use client'

// One restaurant: its picture, its facts and its whole menu, read through Swiggy Food MCP's get_restaurant_menu.

import { useState } from 'react'

import { useParams, useRouter } from 'next/navigation'

import { ArrowLeft, Bike, MapPin } from 'lucide-react'

import { Art } from '@/components/app/art'
import { DishCard, Stars } from '@/components/app/food-bits'
import { Empty, ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Switch } from '@/components/ui/switch'
import { restaurantArt } from '@/lib/art'
import { useApi } from '@/lib/use-api'

export default function RestaurantPage() {
  const { rid } = useParams<{ rid: string }>()
  const router = useRouter()
  const menu = useApi<any>(`/food/restaurants/${encodeURIComponent(rid)}/menu`)
  const nearby = useApi<any>('/food/nearby')
  const league = useApi<any>('/league')
  const [veg, setVeg] = useState(false)
  const r = menu.data?.restaurant
  const near = nearby.data?.restaurants.find((x: any) => x.id === rid)
  const cats = (menu.data?.categories ?? []).map((c: any) => ({ ...c, items: c.items.filter((i: any) => !veg || i.isVeg) })).filter((c: any) => c.items.length)
  const mixed = (menu.data?.categories ?? []).some((c: any) => c.items.some((i: any) => !i.isVeg))
  const revives = league.data?.at_risk && league.data.backlogs.left > 0 && near?.new_to_you

  return (
    <div className='pb-6'>
      <div className='dish-tile relative flex h-[218px] items-end justify-center overflow-hidden'>
        <button
          type='button'
          aria-label='Back'
          onClick={() => (window.history.length > 1 ? router.back() : router.push('/app/order'))}
          className='bg-card absolute top-3 left-3 z-10 grid size-10 place-items-center rounded-full shadow-md'
        >
          <ArrowLeft className='size-5' strokeWidth={2.4} />
        </button>
        <Art name={restaurantArt(rid, `${r?.cuisines?.join(' ') ?? ''} ${r?.name ?? ''}`)} size={290} eager className='pop-in translate-y-4' />
      </div>

      {menu.error ? (
        <div className='p-4'>
          <ErrorBlock message={menu.error.message} onRetry={menu.reload} />
        </div>
      ) : !menu.data ? (
        <LoadingBlock rows={4} className='p-4' />
      ) : (
        <>
          <section className='tile relative z-10 mx-4 -mt-6 p-4'>
            <div className='flex items-start gap-3'>
              <div className='min-w-0 flex-1'>
                <h1 className='text-[22px] leading-tight font-extrabold tracking-tight'>{r.name}</h1>
                <p className='text-muted-foreground mt-0.5 text-[13px]'>
                  {r.cuisines?.join(', ')}
                  {near?.cost_for_two ? `, ${near.cost_for_two}` : ''}
                </p>
              </div>
              <span className='text-center'>
                <Stars value={r.avgRating} />
                {near?.ratings && <span className='text-muted-foreground mt-1 block text-[11px] font-semibold'>{near.ratings}</span>}
              </span>
            </div>
            <p className='mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-[13px] font-bold'>
              {r.deliveryTime && (
                <span className='flex items-center gap-1.5'>
                  <Bike className='text-primary size-4' /> {Math.round(r.deliveryTime)} mins to your gate
                </span>
              )}
              {near?.distance_km != null && (
                <span className='flex items-center gap-1.5'>
                  <MapPin className='text-primary size-4' /> {near.distance_km} km
                </span>
              )}
            </p>
            {revives ? (
              <p className='bg-accent text-accent-foreground mt-3 flex items-center gap-2 rounded-xl p-2 text-[13px] leading-snug font-bold'>
                <Art name='flame' size={32} /> You’ve never ordered here, so one order revives your missed week.
              </p>
            ) : (
              near?.partner && (
                <p className='bg-muted mt-3 flex items-center gap-2 rounded-xl p-2 text-[13px] leading-snug font-semibold'>
                  <Art name='tiffin' size={32} /> A Tiffin partner. Its dishes cost less when you book the night before.
                </p>
              )
            )}
          </section>

          <div className='px-4 pt-5'>
            {mixed && (
              <label className='text-success flex items-center gap-2 text-[13px] font-extrabold'>
                <Switch checked={veg} onCheckedChange={setVeg} className='data-checked:bg-success' /> Veg only
              </label>
            )}
            {cats.length === 0 ? (
              <Empty art='thali' title='No veg dishes here'>
                Turn off Veg to see the full menu.
              </Empty>
            ) : (
              cats.map((c: any) => (
                <section key={c.title} className='mt-5'>
                  <h2 className='text-[18px] font-extrabold tracking-tight'>
                    {c.title} <span className='text-muted-foreground font-bold'>({c.items.length})</span>
                  </h2>
                  <ul className='divide-y'>
                    {c.items.map((i: any) => (
                      <DishCard
                        key={i.id}
                        tour={`add-${i.id}`}
                        dish={{ id: i.id, name: i.name, price: i.price, isVeg: i.isVeg, restaurantId: r.id, restaurantName: r.name, rating: i.rating, description: i.description, bestseller: i.isBestseller }}
                      />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
