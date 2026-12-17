'use client'

import { useState } from 'react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead } from '@/components/ops/kit'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { weekLabel } from '@/lib/format'
import { useApi } from '@/lib/use-api'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function heat(v: number, max: number) {
  const t = max ? Math.min(1, v / max) : 0
  const pct = Math.round(8 + t * 82)
  return { background: `color-mix(in oklab, var(--chart-treated) ${pct}%, var(--card))`, color: t > 0.55 ? '#fff' : undefined }
}

export default function ForecastPage() {
  const [which, setWhich] = useState<'this' | 'next'>('this')
  const f = useApi<any>(`/ops/forecast?which=${which}`)
  const d = f.data

  return (
    <>
      <PageHead
        title='Demand forecast'
        sub='Expected Tiffin meals per gate and slot, so partners can plan the week. The final count always comes the night before.'
        action={
          <Tabs value={which} onValueChange={v => setWhich(v as 'this' | 'next')}>
            <TabsList>
              <TabsTrigger value='this'>This week</TabsTrigger>
              <TabsTrigger value='next'>Next week</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      {f.error ? (
        <ErrorBlock message={f.error.message} onRetry={f.reload} />
      ) : !d ? (
        <LoadingBlock rows={4} />
      ) : (
        <div className='space-y-5'>
          {d.headline && (
            <div className='bg-accent text-accent-foreground rounded-2xl p-4 text-sm'>
              <b>
                ~{Math.round(d.headline.total)} orders from {d.headline.hostel} on {d.headline.day_name} {d.headline.meal}
              </b>{' '}
              (80% range {d.headline.low} to {d.headline.high}): the busiest slot of {weekLabel(d.week_start)}.
            </div>
          )}
          <HostelGrid d={d} />
          <PartnerSheet d={d} />
          <Card title='How this is computed'>
            <ul className='text-muted-foreground list-disc space-y-1 pl-5 text-sm'>
              <li>
                <b className='text-foreground'>Booked meals</b> may still be skipped. Each is a coin flip with the campus skip rate ({(d.plan_skip_rate * 100).toFixed(1)}%,
                Beta(1,9)-smoothed), so the count is Poisson-binomial: mean Σp, variance Σp(1-p).
              </li>
              <li>
                <b className='text-foreground'>New bookings</b>: for every resident without a plan, the menu model’s P(skip) on a flagged meal × P(book | flagged) ={' '}
                {d.p_book_given_flagged} (an assumption to replace with pilot data).
              </li>
              <li>Ranges are 80% normal intervals. Past slots are exact. A week with no mess menu yet only counts booked meals.</li>
            </ul>
          </Card>
        </div>
      )}
    </>
  )
}

function HostelGrid({ d }: { d: any }) {
  const max = Math.max(1, ...d.hostels.flatMap((h: any) => h.cells.map((c: any) => c.total)))
  return (
    <Card title='By gate' sub='Expected orders. Darker means busier. Hover a cell for the breakdown.'>
      <div className='overflow-x-auto'>
        <table className='w-full min-w-[720px] border-separate border-spacing-[2px] text-center text-xs'>
          <thead>
            <tr>
              <th className='w-28' />
              {DAYS.map(day => (
                <th key={day} colSpan={2} className='text-muted-foreground pb-1 font-semibold'>
                  {day}
                </th>
              ))}
            </tr>
            <tr>
              <th />
              {DAYS.flatMap(day => [
                <th key={day + 'l'} className='text-muted-foreground text-[10px] font-medium'>Lunch</th>,
                <th key={day + 'd'} className='text-muted-foreground text-[10px] font-medium'>Dinner</th>
              ])}
            </tr>
          </thead>
          <tbody>
            {d.hostels.map((h: any) => (
              <tr key={h.hostel_id}>
                <th className='pr-2 text-left text-[13px] font-semibold whitespace-nowrap'>
                  {h.hostel} <span className='text-muted-foreground font-normal'>{h.gate}</span>
                </th>
                {h.cells.map((c: any) => (
                  <td
                    key={c.day + c.meal}
                    className='tabular rounded-md py-2 font-semibold'
                    style={heat(c.total, max)}
                    title={`${h.hostel} ${c.day_name} ${c.meal}: ${c.booked} booked, ~${c.new_expected} new expected, ${c.total} in all (80%: ${c.low} to ${c.high})`}
                  >
                    {Math.round(c.total)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function PartnerSheet({ d }: { d: any }) {
  const slots = DAYS.flatMap((_, i) => [
    { day: i, slot: 'lunch_1pm', label: '1 pm' },
    { day: i, slot: 'lunch_2pm', label: '2 pm' },
    { day: i, slot: 'dinner_8pm', label: '8 pm' },
    { day: i, slot: 'dinner_10pm', label: '10 pm' }
  ]).filter(s => d.partners.some((p: any) => p.cells.some((c: any) => c.day === s.day && c.slot === s.slot)))
  return (
    <Card title='Partner prep sheet' sub='What each restaurant should expect, by gate-drop slot (mean, 80% range).'>
      <div className='overflow-x-auto'>
        <table className='w-full min-w-[760px] text-xs'>
          <thead>
            <tr className='text-muted-foreground border-b'>
              <th className='py-2 text-left font-semibold'>Restaurant</th>
              {slots.map(s => (
                <th key={s.day + s.slot} className='px-1 py-2 text-center font-medium'>
                  {DAYS[s.day]} {s.label}
                </th>
              ))}
              <th className='py-2 text-right font-semibold'>Week</th>
            </tr>
          </thead>
          <tbody>
            {d.partners.map((p: any) => (
              <tr key={p.id} className='border-b last:border-0'>
                <td className='py-2 pr-2 font-semibold whitespace-nowrap'>{p.name}</td>
                {slots.map(s => {
                  const c = p.cells.find((x: any) => x.day === s.day && x.slot === s.slot)
                  return (
                    <td key={s.day + s.slot} className='tabular px-1 py-2 text-center' title={c ? `${c.low} to ${c.high}` : undefined}>
                      {c ? Math.round(c.mean) : <span className='text-muted-foreground'>0</span>}
                    </td>
                  )
                })}
                <td className='tabular py-2 text-right font-bold'>{Math.round(p.week_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
