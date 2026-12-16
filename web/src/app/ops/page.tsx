'use client'

import Link from 'next/link'

import { ArrowRight, Bike, CalendarRange, FlaskConical, Store } from 'lucide-react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, fmtMetric, PageHead, Pill, Stat } from '@/components/ops/kit'
import { dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'

export default function OpsOverview() {
  const o = useApi<any>('/ops/overview')
  const f = useApi<any>('/ops/forecast?which=this')
  const g = useApi<any>('/ops/gate-drops')
  const p = useApi<any>('/ops/partners')
  const pilot = useApi<any>('/ops/pilot')

  if (o.error) return <ErrorBlock message={o.error.message} onRetry={o.reload} />
  if (!o.data) return <LoadingBlock rows={4} />
  const d = o.data
  const drops = g.data?.drops ?? []
  const avg = drops.length ? drops.reduce((s: number, x: any) => s + x.orders, 0) / drops.length : 0
  const replace = p.data?.partners.find((x: any) => x.replace)

  return (
    <>
      <PageHead title='Overview' sub={`Pilot Campus · campus time ${dayTime(d.now)}`} />
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <Stat label='Enrolled students' value={d.enrolled.toLocaleString('en-IN')} hint={`${d.light_users.toLocaleString('en-IN')} light users (≤3 orders last month)`} />
        <Stat label='Mess Shield meals this week' value={d.meals_this_week} hint={`${d.subscribers_this_week} subscribers`} />
        <Stat label='Mess Shield GMV this week' value={rupees(d.gmv_this_week_rs)} hint='Meal value after discounts' />
        <Stat label='Skipped before cut-off' value={d.skipped_this_week} hint='Not charged' />
      </div>

      <div className='mt-5 grid gap-5 lg:grid-cols-3'>
        <Card title={<span className='flex items-center gap-2'><CalendarRange className='text-primary size-4' /> Busiest slot this week</span>}>
          {f.data?.headline ? (
            <>
              <p className='tabular text-3xl font-extrabold'>~{Math.round(f.data.headline.total)} orders</p>
              <p className='text-muted-foreground text-sm'>
                {f.data.headline.hostel}, {f.data.headline.day_name} {f.data.headline.meal} · 80% range {f.data.headline.low}–{f.data.headline.high}
              </p>
              <p className='text-muted-foreground mt-2 text-xs'>
                {f.data.headline.booked} already booked + ~{f.data.headline.new_expected} expected from flagged meals.
              </p>
            </>
          ) : (
            <LoadingBlock rows={1} />
          )}
          <Link href='/ops/forecast' className='text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold'>
            Partner forecast <ArrowRight className='size-3.5' />
          </Link>
        </Card>

        <Card title={<span className='flex items-center gap-2'><Bike className='text-primary size-4' /> Today&apos;s gate drops</span>}>
          <p className='tabular text-3xl font-extrabold'>{drops.length ? avg.toFixed(1) : '—'}</p>
          <p className='text-muted-foreground text-sm'>orders per drop on average (target 15+)</p>
          <div className='mt-2'>
            <Pill ok={avg >= 15}>{drops.filter((x: any) => x.meets_target).length} of {drops.length} drops at target</Pill>
          </div>
          <Link href='/ops/drops' className='text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold'>
            Rider plan <ArrowRight className='size-3.5' />
          </Link>
        </Card>

        <Card title={<span className='flex items-center gap-2'><Store className='text-primary size-4' /> Partner quality</span>}>
          <p className='tabular text-3xl font-extrabold'>★ {p.data?.avg_rating?.toFixed(2) ?? '—'}</p>
          <p className='text-muted-foreground text-sm'>average rating, last 28 days (target 4.0+)</p>
          {replace && (
            <p className='mt-2 text-sm'>
              Replace this week: <b>{replace.name}</b> (★ {replace.avg}, {replace.ratings} ratings)
            </p>
          )}
          <Link href='/ops/partners' className='text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold'>
            All partners <ArrowRight className='size-3.5' />
          </Link>
        </Card>
      </div>

      <Card
        className='mt-5'
        title={<span className='flex items-center gap-2'><FlaskConical className='text-primary size-4' /> Pilot scorecard (simulated)</span>}
        action={<Link href='/ops/pilot' className='text-primary text-sm font-semibold'>Details</Link>}
      >
        {pilot.data ? (
          <div className='grid gap-2 sm:grid-cols-2 lg:grid-cols-3'>
            {pilot.data.metrics.map((m: any) => (
              <div key={m.key} className='flex items-start justify-between gap-3 rounded-xl border p-3'>
                <div>
                  <p className='text-xs font-semibold'>{m.label}</p>
                  <p className='text-muted-foreground text-[11px]'>
                    target {m.direction === '>=' ? '≥' : '<'} {fmtMetric(m.target, m.unit)}
                  </p>
                </div>
                <div className='text-right'>
                  <p className='tabular font-extrabold'>{fmtMetric(m.value, m.unit)}</p>
                  <Pill ok={m.met}>{m.met ? 'met' : 'missed'}</Pill>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <LoadingBlock rows={2} />
        )}
      </Card>
    </>
  )
}
