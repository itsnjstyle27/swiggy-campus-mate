'use client'

import { useState } from 'react'

import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, fmtMetric, PageHead, Pill, SimNote, Stat } from '@/components/ops/kit'
import { useApi } from '@/lib/use-api'

const AXIS = { fontSize: 11, fill: 'var(--muted-foreground)' }

function TipBox({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className='bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-md'>
      <p className='mb-1 font-semibold'>{label <= 0 ? `Before pilot, week ${label}` : `Pilot week ${label}`}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className='flex items-center gap-2'>
          <span className='inline-block size-2 rounded-full' style={{ background: p.stroke }} />
          <span className='text-muted-foreground'>{p.name}</span>
          <b className='tabular ml-auto'>{Number(p.value).toFixed(2)}</b>
        </p>
      ))}
    </div>
  )
}

export default function PilotPage() {
  const p = useApi<any>('/ops/pilot')
  const [table, setTable] = useState(false)
  if (p.error) return <ErrorBlock message={p.error.message} onRetry={p.reload} />
  if (!p.data) return <LoadingBlock rows={4} />
  const d = p.data
  const series = [...d.series.pre, ...d.series.pilot]
  const last = series[series.length - 1]

  return (
    <>
      <PageHead
        title='Pilot results'
        sub={`${d.design.pilot_weeks}-week pilot on ${d.design.campuses} campuses: ${d.design.students_treated} students in pilot hostels vs ${d.design.students_comparison} in comparison hostels. ${d.design.eligibility}.`}
      />
      <SimNote>
        This page runs the real analysis on a simulated pilot (ml/pilot.py), so the method is ready when real orders arrive. Effects here are assumptions, not findings.
      </SimNote>

      <div className='mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <Stat label='Extra orders per student' value={`${d.did.per_month} / month`} hint={`95% CI ${d.did.ci95_month[0]} to ${d.did.ci95_month[1]} (target ≥ 3)`} tone={d.did.per_month >= 3 ? 'good' : 'bad'} />
        <Stat label='Per week (difference-in-differences)' value={d.did.per_week.toFixed(2)} hint={`95% CI ${d.did.ci95[0]} to ${d.did.ci95[1]}, student bootstrap`} />
        <Stat label='Pre-trend check' value={d.pre_trend.ok ? 'Passes' : 'Fails'} hint={`gap slope ${d.pre_trend.slope_per_week} orders/week before launch`} tone={d.pre_trend.ok ? 'good' : 'bad'} />
        <Stat
          label={`Stop rule at week ${d.stop_rule.week}`}
          value={`₹${d.stop_rule.cost_per_extra_order.toFixed(2)}`}
          hint={`per extra order (limit ₹${d.stop_rule.limit}). ${d.stop_rule.action}`}
          tone={d.stop_rule.triggered ? 'bad' : 'good'}
        />
      </div>

      <Card
        className='mt-5'
        title='Orders per student per week'
        sub='Pilot hostels against comparison hostels. The League launches after week 0; the gap after that is the effect.'
        action={
          <button type='button' className='text-primary text-xs font-semibold' onClick={() => setTable(t => !t)} aria-pressed={table}>
            {table ? 'Show chart' : 'Show table'}
          </button>
        }
      >
        {table ? (
          <table className='w-full max-w-md text-sm'>
            <thead>
              <tr className='text-muted-foreground border-b text-xs'>
                <th className='py-1.5 text-left'>Week</th>
                <th className='py-1.5 text-right'>Pilot hostels</th>
                <th className='py-1.5 text-right'>Comparison</th>
              </tr>
            </thead>
            <tbody>
              {series.map((r: any) => (
                <tr key={r.week} className='border-b last:border-0'>
                  <td className='py-1.5'>{r.week <= 0 ? `Pre ${r.week}` : `Pilot ${r.week}`}</td>
                  <td className='tabular py-1.5 text-right'>{r.treated.toFixed(2)}</td>
                  <td className='tabular py-1.5 text-right'>{r.comparison.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className='h-72'>
            <ResponsiveContainer initialDimension={{ width: 640, height: 260 }} width='100%' height='100%'>
              <LineChart data={series} margin={{ top: 8, right: 110, bottom: 4, left: -12 }}>
                <CartesianGrid vertical={false} stroke='var(--border)' />
                <ReferenceArea x1={0.5} x2={last.week} fill='var(--muted)' fillOpacity={0.5} />
                <ReferenceLine x={0.5} stroke='var(--muted-foreground)' strokeDasharray='3 3' label={{ value: 'Launch', position: 'insideTopRight', ...AXIS }} />
                <XAxis dataKey='week' type='number' domain={['dataMin', 'dataMax']} ticks={series.map((s: any) => s.week)} tick={AXIS} axisLine={false} tickLine={false} />
                <YAxis tick={AXIS} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<TipBox />} cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }} />
                <Line
                  dataKey='treated'
                  name='Pilot hostels'
                  stroke='var(--chart-treated)'
                  strokeWidth={2}
                  dot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)', fill: 'var(--chart-treated)' }}
                  label={(props: any) =>
                    props.index === series.length - 1 ? (
                      <text x={props.x + 10} y={props.y + 4} fontSize={12} fill='var(--foreground)' fontWeight={600}>
                        Pilot hostels
                      </text>
                    ) : null
                  }
                  isAnimationActive={false}
                />
                <Line
                  dataKey='comparison'
                  name='Comparison'
                  stroke='var(--chart-compare)'
                  strokeWidth={2}
                  dot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)', fill: 'var(--chart-compare)' }}
                  label={(props: any) =>
                    props.index === series.length - 1 ? (
                      <text x={props.x + 10} y={props.y + 4} fontSize={12} fill='var(--foreground)' fontWeight={600}>
                        Comparison
                      </text>
                    ) : null
                  }
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className='mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2'>
        <Card title='Success metrics' sub='The targets this pilot would be judged on.'>
          <ul className='divide-y'>
            {d.metrics.map((m: any) => (
              <li key={m.key} className='flex items-center justify-between gap-3 py-2.5'>
                <div>
                  <p className='text-sm font-semibold'>{m.label}</p>
                  <p className='text-muted-foreground text-xs'>
                    target {m.direction === '>=' ? '≥' : '<'} {fmtMetric(m.target, m.unit)}
                    {m.ci ? `, 95% CI ${m.ci[0]} to ${m.ci[1]}` : ''}
                  </p>
                </div>
                <div className='flex items-center gap-2'>
                  <span className='tabular text-sm font-extrabold'>{fmtMetric(m.value, m.unit)}</span>
                  <Pill ok={m.met}>{m.met ? 'met' : 'missed'}</Pill>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title='Effect by campus' sub='Extra orders per student per month, 95% CI. Check the effect holds everywhere before scaling.'>
          <CampusIntervals rows={d.by_campus} target={3} />
          <div className='mt-5'>
            <p className='mb-2 text-sm font-semibold'>Stop rule, week by week</p>
            <table className='w-full text-sm'>
              <thead>
                <tr className='text-muted-foreground border-b text-xs'>
                  <th className='py-1.5 text-left'>Pilot week</th>
                  <th className='py-1.5 text-right'>Extra orders (cum.)</th>
                  <th className='py-1.5 text-right'>Reward cost (cum.)</th>
                  <th className='py-1.5 text-right'>₹ per extra order</th>
                </tr>
              </thead>
              <tbody>
                {d.series.pilot.map((r: any) => (
                  <tr key={r.week} className='border-b last:border-0'>
                    <td className='py-1.5'>{r.week}</td>
                    <td className='tabular py-1.5 text-right'>{Math.round(r.extra_orders_cum).toLocaleString('en-IN')}</td>
                    <td className='tabular py-1.5 text-right'>₹{Math.round(r.reward_cost_cum).toLocaleString('en-IN')}</td>
                    <td className={`tabular py-1.5 text-right font-semibold ${r.cost_per_extra_order > d.stop_rule.limit ? 'text-destructive' : ''}`}>
                      ₹{r.cost_per_extra_order.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className='text-muted-foreground mt-2 text-xs'>Rule: if this passes ₹{d.stop_rule.limit} by week {d.stop_rule.week}, cut the Daily Run bonuses first.</p>
          </div>
        </Card>
      </div>
    </>
  )
}

function CampusIntervals({ rows, target }: { rows: any[]; target: number }) {
  const hi = Math.max(target, ...rows.map(r => r.ci95_month[1])) * 1.1
  const x = (v: number) => `${(v / hi) * 100}%`
  return (
    <div className='space-y-3'>
      {rows.map(r => (
        <div key={r.campus} className='grid grid-cols-[120px_1fr_52px] items-center gap-3 text-sm'>
          <span className='font-semibold'>{r.campus}</span>
          <div className='bg-muted relative h-6 rounded-md'>
            <span className='absolute inset-y-0 border-l border-dashed' style={{ left: x(target), borderColor: 'var(--muted-foreground)' }} title={`Target ${target}`} />
            <span className='absolute top-1/2 h-1 -translate-y-1/2 rounded-full' style={{ left: x(r.ci95_month[0]), width: `calc(${x(r.ci95_month[1])} - ${x(r.ci95_month[0])})`, background: 'var(--chart-treated)', opacity: 0.45 }} />
            <span className='absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2' style={{ left: x(r.per_month), background: 'var(--chart-treated)', borderColor: 'var(--card)' }} />
          </div>
          <span className='tabular text-right font-bold'>{r.per_month}</span>
        </div>
      ))}
      <p className='text-muted-foreground text-xs'>Dashed line: target of {target} extra orders a month.</p>
    </div>
  )
}
