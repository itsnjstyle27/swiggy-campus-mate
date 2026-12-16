'use client'

import Link from 'next/link'

import { AlertTriangle, ArrowRight, Clock, ShieldCheck, Star, Trophy, Wallet } from 'lucide-react'

import { BadgeCelebration, BadgeIcon, WeekDots } from '@/components/app/attendance-bits'
import { MealRow } from '@/components/app/meal-row'
import { NewTag } from '@/components/app/promo'
import { Empty, ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { deadline, relative } from '@/lib/format'
import { useApi } from '@/lib/use-api'

const LINKS = [
  { href: '/app/mess-shield', label: 'Mess Shield', sub: 'Plan the week', icon: ShieldCheck },
  { href: '/app/attendance', label: 'Register', sub: 'Streak & Backlog', icon: Trophy },
  { href: '/app/wallet', label: 'Wallet', sub: 'Meal money', icon: Wallet }
]

export default function Campus() {
  const att = useApi<any>('/attendance')
  const week = useApi<any>('/mess-shield/week?which=this')
  const upcoming = useApi<any[]>('/mess-shield/upcoming')

  if (att.loading && !att.data) return <LoadingBlock rows={4} />
  if (att.error) return <ErrorBlock message={att.error.message} onRetry={att.reload} />
  const a = att.data
  if (!a?.enrolled) return null

  const needed = a.this_week.needed
  const toRate = (upcoming.data ?? []).filter(m => m.status === 'delivered' && !m.rating)
  const next = (upcoming.data ?? []).filter(m => m.status === 'scheduled' || m.status === 'locked')
  const flagged = week.data?.flagged?.length ?? 0

  return (
    <div className='space-y-6'>
      <BadgeCelebration rewards={a.rewards} />

      <header>
        <p className='flex items-center gap-2'>
          <NewTag>NEW ON SWIGGY</NewTag>
          <span className='text-muted-foreground text-xs font-semibold'>For hostel students</span>
        </p>
        <h1 className='mt-1.5 text-2xl font-extrabold tracking-tight'>Campus</h1>
        <p className='text-muted-foreground text-sm'>Skip bad mess meals, keep a weekly streak, earn Instamart and Dineout rewards.</p>
      </header>

      <nav aria-label='Campus' className='grid grid-cols-3 gap-2'>
        {LINKS.map(l => (
          <Link key={l.href} href={l.href} className='bg-card hover:border-primary/40 flex flex-col items-start gap-2 rounded-2xl border p-3 transition-colors'>
            <span className='bg-accent text-primary grid size-9 place-items-center rounded-xl'>
              <l.icon className='size-[18px]' />
            </span>
            <span>
              <span className='block text-[13px] leading-tight font-bold'>{l.label}</span>
              <span className='text-muted-foreground block text-[11px]'>{l.sub}</span>
            </span>
          </Link>
        ))}
      </nav>

      {a.at_risk && (
        <Link href='/app/attendance#save' className='border-warning/40 bg-warning/10 flex items-start gap-3 rounded-2xl border p-3.5'>
          <AlertTriangle className='text-warning mt-0.5 size-5 shrink-0' />
          <span className='flex-1 text-sm'>
            <b>Last week is at risk.</b> Save it with a Backlog by {deadline(a.at_risk.deadline)} ({relative(a.at_risk.deadline, a.now).replace('in ', '')} left), or your badge drops a level.
          </span>
          <ArrowRight className='mt-0.5 size-4' />
        </Link>
      )}

      <section aria-labelledby='att' className='bg-card rounded-3xl border p-5 shadow-xs'>
        <div className='flex items-start justify-between gap-3'>
          <div>
            <p id='att' className='text-muted-foreground text-xs font-semibold'>Swiggy Attendance · this week</p>
            <p className='mt-1 text-2xl font-extrabold tracking-tight'>
              {needed === 0 ? 'Present this week' : `${needed} more order${needed > 1 ? 's' : ''} to go`}
            </p>
            <p className='text-muted-foreground mt-0.5 text-sm'>
              {needed === 0 ? 'Week counted. See you next week.' : `Week closes ${relative(a.this_week.closes_at, a.now)}`}
            </p>
          </div>
          {a.badge ? <BadgeIcon badge={a.badge.key} /> : null}
        </div>
        <div className='mt-4 flex items-center justify-between'>
          <WeekDots orders={a.this_week.orders} target={a.target} />
          <div className='text-right'>
            <p className='tabular text-2xl font-extrabold'>{a.streak}</p>
            <p className='text-muted-foreground text-xs font-semibold'>week streak</p>
          </div>
        </div>
        {a.next_badge && (
          <p className='bg-muted mt-4 rounded-xl px-3 py-2 text-[13px]'>
            {a.next_badge.weeks_to_go === 1 ? 'One more week' : `${a.next_badge.weeks_to_go} more weeks`} to{' '}
            <b>{a.next_badge.name}</b>: {a.next_badge.perk_pct}% off Mess Shield + {a.next_badge.bonus}.
          </p>
        )}
        <div className='mt-4 grid grid-cols-2 gap-2'>
          <Button variant='brand' className='h-10' render={<Link href='/app/mess-shield' />}>
            <ShieldCheck /> Plan meals
          </Button>
          <Button variant='outline' className='h-10' render={<Link href='/app/attendance' />}>
            Register
          </Button>
        </div>
      </section>

      {toRate.length > 0 && (
        <section>
          <SectionTitle>How was it?</SectionTitle>
          <div className='space-y-2'>
            {toRate.map(m => (
              <MealRow key={m.id} meal={m} now={a.now} />
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle action={<Link href='/app/mess-shield' className='text-primary text-sm font-semibold'>See week</Link>}>
          Mess Shield
        </SectionTitle>
        {next.length > 0 ? (
          <div className='space-y-2'>
            {next.slice(0, 3).map(m => (
              <MealRow key={m.id} meal={m} now={a.now} />
            ))}
          </div>
        ) : week.data?.menu_status === 'missing' ? (
          <Empty icon={<ShieldCheck className='size-5' />} title='No mess menu yet this week'
            action={<Button variant='brand' render={<Link href='/app/mess-shield' />}>Add the menu</Button>}>
            One photo from anyone in your hostel works for everyone.
          </Empty>
        ) : (
          <Empty
            icon={<ShieldCheck className='size-5' />}
            title={flagged ? `${flagged} meal${flagged > 1 ? 's' : ''} you'll probably skip` : 'Nothing booked yet'}
            action={<Button variant='brand' render={<Link href='/app/mess-shield' />}>{flagged ? 'See replacements' : 'Open Mess Shield'}</Button>}
          >
            {flagged ? 'We read your mess menu. Swap those meals for ₹99–149 dishes, dropped at your gate.' : 'Your mess menu looks fine this week.'}
          </Empty>
        )}
      </section>

      <section className='text-muted-foreground flex items-center gap-2 text-xs'>
        <Clock className='size-3.5' /> Lunch cut-off 9 pm the night before · dinner cut-off 2 pm
        <Star className='ml-auto size-3.5' /> Orders ₹149+ count
      </section>
    </div>
  )
}
