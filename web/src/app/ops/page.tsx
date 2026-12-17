'use client'

import type { ReactNode } from 'react'

import Link from 'next/link'

import { ArrowRight, Bike, CalendarRange, ChefHat, FlaskConical, Star } from 'lucide-react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, fmtMetric, PageHead, Pill, Stat } from '@/components/ops/kit'
import { dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'

const num = (n: number) => n.toLocaleString('en-IN')

function Head({ icon: Icon, children }: { icon: typeof Bike; children: ReactNode }) {
  return (
    <span className='flex items-center gap-2'>
      <Icon className='text-primary size-4' /> {children}
    </span>
  )
}
function More({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className='text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold'>
      {children} <ArrowRight className='size-3.5' />
    </Link>
  )
}

export default function OpsOverview() {
  const o = useApi<any>('/ops/overview')
  const f = useApi<any>('/ops/forecast?which=this')
  const g = useApi<any>('/ops/gate-drops')
  const p = useApi<any>('/ops/partners')
  const pilot = useApi<any>('/ops/pilot')

  if (o.error) return <ErrorBlock message={o.error.message} onRetry={o.reload} />
  if (!o.data) return <LoadingBlock rows={4} />
  const d = o.data
  const h = f.data?.headline
  const review = p.data?.partners.find((x: any) => x.replace)

  return (
    <>
      <PageHead title='Overview' sub={`Pilot campus, ${dayTime(d.now)}. Every number here is simulated.`} />
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <Stat label='Students in the League' value={num(d.enrolled)} hint={`${num(d.light_users)} ordered 3 times or less last month`} />
        <Stat label='Tiffin meals this week' value={num(d.tiffin_meals)} hint={`${num(d.leave_meals)} Meal Leave, ${num(d.full_meals)} Full Tiffin`} />
        <Stat label='Tiffin value this week' value={rupees(d.tiffin_value_rs)} hint={`${num(d.tiffin_students)} students, after discounts`} />
        <Stat label='Skipped in time' value={num(d.skipped)} hint='Never charged' />
      </div>

      <div className='mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3'>
        <Card title={<Head icon={ChefHat}>Food the mess won’t waste on {d.tomorrow.day_name}</Head>}>
          <p className='tabular text-3xl font-extrabold'>{num(d.tomorrow.plates_not_cooked)} plates</p>
          <p className='text-muted-foreground text-sm'>
            {d.tomorrow.final ? 'Final count. The messes and restaurants have it.' : `Count so far. It locks at ${dayTime(d.tomorrow.cutoff)}.`}
          </p>
          <More href='/ops/night-before'>Night-before count</More>
        </Card>
        <Card title={<Head icon={CalendarRange}>Busiest slot this week</Head>}>
          {h ? (
            <>
              <p className='tabular text-3xl font-extrabold'>~{Math.round(h.total)} meals</p>
              <p className='text-muted-foreground text-sm'>
                {h.hostel}, {h.day_name} {h.meal} (80% range {h.low} to {h.high})
              </p>
            </>
          ) : (
            <LoadingBlock rows={1} />
          )}
          <More href='/ops/forecast'>Demand forecast</More>
        </Card>
        <Card title={<Head icon={Bike}>Today’s gate drops</Head>}>
          {g.data ? (
            <>
              <p className='tabular text-3xl font-extrabold'>{g.data.avg_orders_per_drop}</p>
              <p className='text-muted-foreground text-sm'>
                meals a drop on average, target {g.data.target}. {g.data.drops.filter((x: any) => x.meets_target).length} of {g.data.drops.length} drops reach it.
              </p>
            </>
          ) : (
            <LoadingBlock rows={1} />
          )}
          <More href='/ops/drops'>Rider plan</More>
        </Card>
      </div>

      {review && (
        <Link href='/ops/partners' className='bg-card mt-5 flex items-center gap-3 rounded-2xl border p-4 text-sm'>
          <Star className='text-primary size-4' />
          <span className='flex-1'>
            <b>{review.name}</b> is the lowest-rated partner this week ({review.avg} from {review.ratings} ratings). Review or replace it.
          </span>
          <ArrowRight className='text-muted-foreground size-4' />
        </Link>
      )}

      <Card
        className='mt-5'
        title={<Head icon={FlaskConical}>Pilot scorecard (simulated)</Head>}
        action={
          <Link href='/ops/pilot' className='text-primary text-sm font-semibold'>
            Details
          </Link>
        }
      >
        {pilot.data ? (
          <div className='grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'>
            {pilot.data.metrics.map((m: any) => (
              <div key={m.key} className='flex items-start justify-between gap-3 rounded-xl border p-3'>
                <div>
                  <p className='text-xs font-semibold'>{m.label}</p>
                  <p className='text-muted-foreground text-[11px]'>
                    target {m.direction === '>=' ? '≥' : '<'} {fmtMetric(m.target, m.unit)}
                  </p>
                </div>
                <div className='shrink-0 text-right'>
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
