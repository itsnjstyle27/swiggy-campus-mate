'use client'

import { useState } from 'react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead, Pill } from '@/components/ops/kit'
import { Input } from '@/components/ui/input'
import { dayDate } from '@/lib/format'
import { useApi } from '@/lib/use-api'

const STATUS: Record<string, string> = { scheduled: 'Taking bookings', locked: 'Count is final', delivered: 'Delivered' }

export default function DropsPage() {
  const [day, setDay] = useState<string>('')
  const g = useApi<any>(`/ops/gate-drops${day ? `?day=${day}` : ''}`)
  const d = g.data
  return (
    <>
      <PageHead
        title='Gate drops'
        sub='All Tiffin meals for one gate and time travel together, which keeps delivery cheap enough for a Tiffin price.'
        action={<Input type='date' value={day || d?.date || ''} onChange={e => setDay(e.target.value)} className='w-44' aria-label='Day' />}
      />
      {g.error ? (
        <ErrorBlock message={g.error.message} onRetry={g.reload} />
      ) : !d ? (
        <LoadingBlock rows={3} />
      ) : d.drops.length === 0 ? (
        <Card>
          <p className='text-muted-foreground text-sm'>No Tiffin meals on {dayDate(d.date)}.</p>
        </Card>
      ) : (
        <>
          <p className='text-muted-foreground mb-4 text-sm'>
            {dayDate(d.date)}: <b className='text-foreground'>{d.orders} meals</b> in {d.drops.length} drops, {d.avg_orders_per_drop} a drop. Target {d.target}. A rider carries up to {d.rider_capacity}.
          </p>
          <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
            {d.drops.map((x: any) => (
              <Card
                key={x.hostel + x.slot}
                title={`${x.hostel}, ${x.gate}`}
                sub={`${x.slot_label.replace(':00', '')} drop. ${STATUS[x.status]}.`}
                action={<Pill ok={x.meets_target}>{x.orders} meals</Pill>}
              >
                <p className='text-sm'>
                  <b>{x.riders}</b> rider{x.riders > 1 ? 's' : ''}, <b>{x.pickups}</b> restaurant pickup{x.pickups > 1 ? 's' : ''}
                </p>
                <ul className='mt-3 space-y-1'>
                  {x.restaurants.map((r: any) => (
                    <li key={r.name} className='flex items-center gap-2 text-sm'>
                      <span className='bg-muted h-1.5 flex-1 overflow-hidden rounded-full'>
                        <span className='block h-full rounded-full' style={{ width: `${(r.orders / x.orders) * 100}%`, background: 'var(--chart-treated)' }} />
                      </span>
                      <span className='w-44 truncate'>{r.name}</span>
                      <span className='tabular w-6 text-right font-semibold'>{r.orders}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  )
}
