'use client'

// What goes out at 9 pm: how many plates each mess cooks tomorrow, and what each restaurant prepares.

import { useState } from 'react'

import { CheckCircle2, Clock } from 'lucide-react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead, Stat } from '@/components/ops/kit'
import { Input } from '@/components/ui/input'
import { cap, dayDate, dayTime } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function NightBeforePage() {
  const [day, setDay] = useState('')
  const n = useApi<any>(`/ops/night-before${day ? `?day=${day}` : ''}`)
  const d = n.data
  return (
    <>
      <PageHead
        title='Night-before count'
        sub='At 9 pm, every mess learns how many students are on leave and every restaurant learns what to prepare. Nobody cooks food that won’t be eaten.'
        action={<Input type='date' value={day || d?.date || ''} onChange={e => setDay(e.target.value)} className='w-44' aria-label='Day' />}
      />
      {n.error ? (
        <ErrorBlock message={n.error.message} onRetry={n.reload} />
      ) : !d ? (
        <LoadingBlock rows={4} />
      ) : (
        <div className='space-y-5'>
          <p className={cn('flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold', d.final ? 'bg-success/10 text-success' : 'bg-warning/15')}>
            {d.final ? <CheckCircle2 className='size-4' /> : <Clock className='size-4' />}
            {d.final ? `Final count for ${dayDate(d.date)}, sent at 9 pm.` : `Count so far for ${dayDate(d.date)}. Students can change it until ${dayTime(d.cutoff)}.`}
          </p>
          <div className='grid grid-cols-2 gap-3 lg:max-w-xl'>
            <Stat label='Mess plates not cooked' value={d.plates_not_cooked} hint='Across all hostel messes' />
            <Stat label='Tiffin meals to prepare' value={d.tiffin_meals} hint={`${d.restaurants.length} partner restaurants`} />
          </div>

          <Card title='For the messes' sub='Plates to cook after leave. Leave also counts students who booked Full Tiffin.'>
            <div className='overflow-x-auto'>
              <table className='w-full min-w-[640px] text-sm'>
                <thead>
                  <tr className='text-muted-foreground border-b text-xs'>
                    <th className='py-2 text-left font-semibold'>Mess</th>
                    <th className='py-2 text-left font-semibold'>Meal</th>
                    <th className='py-2 text-left font-semibold'>Menu</th>
                    <th className='py-2 text-right font-semibold'>Residents</th>
                    <th className='py-2 text-right font-semibold'>On leave</th>
                    <th className='py-2 text-right font-semibold'>Cook</th>
                  </tr>
                </thead>
                <tbody>
                  {d.messes.flatMap((m: any) =>
                    m.meals.map((x: any, i: number) => (
                      <tr key={m.hostel + x.meal} className={cn(i === m.meals.length - 1 && 'border-b last:border-0')}>
                        <td className='py-2 font-semibold'>{i === 0 ? m.hostel : ''}</td>
                        <td className='py-2'>{cap(x.meal)}</td>
                        <td className='text-muted-foreground max-w-xs truncate py-2'>{x.dishes.join(', ') || 'Menu not added yet'}</td>
                        <td className='tabular py-2 text-right'>{m.residents}</td>
                        <td className='tabular py-2 text-right font-semibold'>{x.on_leave}</td>
                        <td className='tabular text-primary py-2 text-right font-extrabold'>{x.plates}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <section>
            <h2 className='mb-3 text-[15px] font-bold'>For the restaurants</h2>
            {d.restaurants.length === 0 && <p className='text-muted-foreground text-sm'>No Tiffin meals booked for this day yet.</p>}
            <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'>
              {d.restaurants.map((r: any) => (
                <Card key={r.id} title={r.name} action={<span className='tabular text-lg font-extrabold'>{r.total}</span>}>
                  <ul className='space-y-1.5 text-[13px]'>
                    {r.lines.map((l: any) => (
                      <li key={l.item + l.slot_label} className='flex items-baseline gap-2'>
                        <span className='text-muted-foreground w-12 shrink-0 text-xs'>{l.slot_label.replace(':00', '')}</span>
                        <span className='min-w-0 flex-1 truncate'>{l.item}</span>
                        <b className='tabular'>{l.count}</b>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
