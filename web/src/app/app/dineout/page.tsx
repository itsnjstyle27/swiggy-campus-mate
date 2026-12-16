'use client'

// Dineout stays as Swiggy has it. Campus adds the Silver and Gold badges' Dineout cash, and marks where it's accepted.

import { useMemo, useState } from 'react'

import { BadgePercent, CalendarCheck, MapPin, Star, Users, UtensilsCrossed } from 'lucide-react'
import { toast } from 'sonner'

import { NewTag, RewardStrip } from '@/components/app/promo'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const FILTERS = ['All', 'Under ₹500 for two', 'Dineout cash', 'Near campus']
const ART = ['bg-[#fff1e8] text-[#c2410c]', 'bg-[#eaf4ff] text-[#1d4ed8]', 'bg-[#ecf8f1] text-[#047857]', 'bg-[#f3eefe] text-[#7c3aed]']

export default function Dineout() {
  const att = useApi<any>('/attendance')
  const places = useApi<any>('/dineout/restaurants')
  const [filter, setFilter] = useState('All')

  const list = useMemo(() => {
    const all: any[] = places.data?.items ?? []
    return all.filter(
      r =>
        filter === 'All' ||
        (filter === 'Under ₹500 for two' && r.costForTwo <= 500) ||
        (filter === 'Dineout cash' && r.cash_ok) ||
        (filter === 'Near campus' && r.distanceKm <= 2)
    )
  }, [places.data, filter])

  return (
    <div className='space-y-4'>
      <header>
        <h1 className='text-2xl font-extrabold tracking-tight text-[#1d4ed8]'>Dineout</h1>
        <p className='text-muted-foreground text-sm'>Book a table near campus. Deals for students all week.</p>
      </header>

      <RewardStrip a={att.data} channel='dineout' />

      <div className='no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4'>
        {FILTERS.map(f => (
          <button
            key={f}
            type='button'
            onClick={() => setFilter(f)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold',
              filter === f && 'border-[#1d4ed8] bg-[#eaf4ff] text-[#1d4ed8] dark:bg-[#1d4ed8]/20'
            )}
          >
            {f}
          </button>
        ))}
      </div>

      {places.error ? (
        <ErrorBlock message={places.error.message} onRetry={places.reload} />
      ) : !places.data ? (
        <LoadingBlock rows={3} />
      ) : (
        <ul className='space-y-3'>
          {list.map((r, i) => (
            <li key={r.id} className='bg-card overflow-hidden rounded-3xl border shadow-xs'>
              <div className={cn('relative grid h-28 place-items-center', ART[i % ART.length])}>
                <UtensilsCrossed className='size-10 opacity-80' strokeWidth={1.5} />
                <span className='absolute bottom-2 left-2 flex items-center gap-1 rounded-lg bg-[#1e1f24]/85 px-2 py-1 text-[11.5px] font-bold text-white'>
                  <BadgePercent className='size-3.5' /> {r.offer}
                </span>
                {r.cash_ok && (
                  <span className='absolute top-2 right-2'>
                    <NewTag>BADGE CASH OK</NewTag>
                  </span>
                )}
              </div>
              <div className='flex items-start gap-3 p-3.5'>
                <div className='min-w-0 flex-1'>
                  <p className='truncate text-[15px] font-extrabold'>{r.name}</p>
                  <p className='text-muted-foreground truncate text-xs'>
                    {r.cuisines?.join(', ')} · {rupees(r.costForTwo)} for two
                  </p>
                  <p className='text-muted-foreground mt-1 flex items-center gap-3 text-xs'>
                    <span className='flex items-center gap-0.5'>
                      <MapPin className='size-3.5' /> {r.distanceKm} km
                    </span>
                    <span className='flex items-center gap-0.5'>
                      <Users className='size-3.5' /> Groups welcome
                    </span>
                  </p>
                </div>
                <span className='bg-success flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-xs font-bold text-white'>
                  {r.avgRating} <Star className='size-3 fill-current' />
                </span>
              </div>
              <div className='border-t px-3.5 py-2.5'>
                <button
                  type='button'
                  onClick={() => toast('Table booking isn’t part of this prototype', { description: 'Silver and Gold badge cash would apply at the table.' })}
                  className='flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1d4ed8] py-2 text-sm font-bold text-white'
                >
                  <CalendarCheck className='size-4' /> Book a table
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className='text-muted-foreground text-center text-[11px]'>Sample restaurants. This prototype spends its Swiggy calls on Food, where Campus lives.</p>
    </div>
  )
}
