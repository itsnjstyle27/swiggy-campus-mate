'use client'

// Dineout stays as Swiggy has it. The League adds the Gold badge's Dineout cash, and marks where it's accepted.

import { useMemo, useState } from 'react'

import { BadgePercent, CalendarCheck, MapPin, Users } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { Stars } from '@/components/app/food-bits'
import { RewardStrip } from '@/components/app/promo'
import { Empty, ErrorBlock, LoadingBlock } from '@/components/app/states'
import { restaurantArt } from '@/lib/art'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const FILTERS = ['All', 'Under ₹500 for two', 'Badge cash accepted', 'Near campus']

export default function Dineout() {
  const att = useApi<any>('/league')
  const places = useApi<any>('/dineout/restaurants')
  const [filter, setFilter] = useState('All')

  const list = useMemo(() => {
    const all: any[] = places.data?.items ?? []
    return all.filter(
      r =>
        filter === 'All' ||
        (filter === FILTERS[1] && r.costForTwo <= 500) ||
        (filter === FILTERS[2] && r.cash_ok) ||
        (filter === FILTERS[3] && r.distanceKm <= 2)
    )
  }, [places.data, filter])

  return (
    <div className='space-y-4'>
      <header>
        <h1 className='text-[26px] leading-tight font-extrabold tracking-tight'>Dineout</h1>
        <p className='text-muted-foreground text-[14px]'>Tables near campus, with student deals all week.</p>
      </header>

      <RewardStrip a={att.data} channel='dineout' />

      <div className='no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4' role='radiogroup' aria-label='Filter restaurants'>
        {FILTERS.map(f => (
          <button
            key={f}
            type='button'
            role='radio'
            aria-checked={filter === f}
            onClick={() => setFilter(f)}
            className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-bold', filter === f ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted')}
          >
            {f}
          </button>
        ))}
      </div>

      {places.error ? (
        <ErrorBlock message={places.error.message} onRetry={places.reload} />
      ) : !places.data ? (
        <LoadingBlock rows={3} />
      ) : list.length === 0 ? (
        <Empty art='pizza' title='No table fits that'>
          Try another filter.
        </Empty>
      ) : (
        <ul className='space-y-4'>
          {list.map(r => (
            <li key={r.id} className='tile overflow-hidden'>
              <div className='dish-tile relative h-[150px] overflow-hidden'>
                <Art name={restaurantArt(r.id, `${r.cuisines?.join(' ')} ${r.name}`)} size={214} className='absolute top-1/2 right-[-18px] -translate-y-1/2' />
                <span className='absolute bottom-3 left-3 flex items-center gap-1 rounded-lg bg-[#1d4ed8] px-2.5 py-1.5 text-[13px] font-extrabold text-white'>
                  <BadgePercent className='size-4' /> {r.offer}
                </span>
                {r.cash_ok && (
                  <span className='absolute top-3 left-3 flex items-center gap-1 rounded-lg bg-[#1e1f24] py-1 pr-2.5 pl-1 text-[11.5px] font-bold text-white'>
                    <Art name='medal-gold' size={22} /> Badge cash accepted
                  </span>
                )}
              </div>
              <div className='p-4'>
                <div className='flex items-start justify-between gap-3'>
                  <p className='min-w-0 truncate text-[17px] font-extrabold tracking-tight'>{r.name}</p>
                  <Stars value={r.avgRating} />
                </div>
                <p className='text-muted-foreground truncate text-[13px]'>
                  {r.cuisines?.join(', ')}, {rupees(r.costForTwo)} for two
                </p>
                <div className='mt-3 flex items-center justify-between gap-3'>
                  <span className='flex items-center gap-3 text-[13px] font-semibold'>
                    <span className='flex items-center gap-1'>
                      <MapPin className='size-4 text-[#1d4ed8]' /> {r.distanceKm} km
                    </span>
                    <span className='flex items-center gap-1'>
                      <Users className='size-4 text-[#1d4ed8]' /> Groups
                    </span>
                  </span>
                  <button
                    type='button'
                    onClick={() => toast('Table booking isn’t part of this prototype', { description: 'Gold badge cash would apply to the bill.' })}
                    className='flex items-center gap-1.5 rounded-xl bg-[#1d4ed8] px-4 py-2.5 text-[13.5px] font-bold text-white'
                  >
                    <CalendarCheck className='size-4' /> Book a table
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className='text-muted-foreground text-center text-[11px]'>Sample restaurants from the simulated Dineout MCP server.</p>
    </div>
  )
}
