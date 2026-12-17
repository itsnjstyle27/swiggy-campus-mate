'use client'

// The League's home: where you stand, what comes next, and the two parts (Attendance and Tiffin) one tap away.

import Link from 'next/link'

import { ArrowRight, ChevronRight } from 'lucide-react'

import { Art, DishTile } from '@/components/app/art'
import { BadgeIcon, nextOrderWins, RewardMoment, WeekDots, WinRow } from '@/components/app/league-bits'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { dishArt } from '@/lib/art'
import { deadline, relative, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function LeaguePage() {
  const league = useApi<any>('/league')
  const me = useApi<any>('/me')
  const tiffin = useApi<any>('/tiffin')
  const wallet = useApi<any>('/wallet')
  const impact = useApi<any>('/tiffin/impact')
  if (league.loading && !league.data) return <LoadingBlock rows={4} />
  if (league.error) return <ErrorBlock message={league.error.message} onRetry={league.reload} />
  const a = league.data
  if (!a?.enrolled) return null
  const wins = nextOrderWins(a)
  const ahead = (tiffin.data?.ahead ?? []).filter((m: any) => m.status !== 'skipped')
  const hostel = me.data?.living === 'hostel'
  const ready = a.rewards.filter((r: any) => !r.used)
  const worth = ready.reduce((s: number, r: any) => s + r.value_rs, 0)

  return (
    <div className='space-y-4'>
      <RewardMoment rewards={a.rewards} />

      {/* standing: the medal, the orders behind it, and what the next one takes */}
      <Link href='/app/attendance' data-tour='attendance' className='promo-rings relative block overflow-hidden rounded-[1.5rem] bg-[#1e1f24] p-5 text-white'>
        <div className='relative z-10 flex items-center'>
          <div className='min-w-0 flex-1'>
            <h1 className='text-[15px] font-bold text-white/75'>Campus League</h1>
            <p className='mt-1 text-[30px] leading-[1.05] font-extrabold tracking-tight'>{a.badge ? `${a.badge.name} badge` : 'No badge yet'}</p>
            <p className='mt-1.5 text-[13.5px] text-white/80'>
              {a.next_badge ? `${a.next_badge.orders_to_go} more order${a.next_badge.orders_to_go === 1 ? '' : 's'} to ${a.next_badge.name}` : `${a.streak_orders} orders in this streak. Top of the League.`}
            </p>
          </div>
          <BadgeIcon badge={a.badge?.key ?? 'bronze'} size='xl' dim={!a.badge} className='glide -my-3 -mr-2' />
        </div>
        <BadgeLine a={a} />
      </Link>

      {a.at_risk && (
        <Link href='/app/attendance#save' className='tile ring-warning/60 flex items-center gap-3 p-3 ring-2'>
          <Art name='flame' size={48} className='opacity-60 grayscale' />
          <span className='flex-1 text-[13.5px] leading-snug'>
            <b className='block text-[15px]'>You missed last week</b>
            Revive it by {deadline(a.at_risk.deadline)} ({relative(a.at_risk.deadline, a.now).replace('in ', '')} left) or your streak{a.badge ? ` and ${a.badge.name} badge restart` : ' restarts'}.
          </span>
          <ChevronRight className='size-5 shrink-0' />
        </Link>
      )}

      <div className='grid grid-cols-2 gap-3'>
        <Link href='/app/attendance' className='tile p-4'>
          <span className='flex items-start justify-between'>
            <span className='text-muted-foreground text-[13px] font-bold'>Weekly Streak</span>
            <Art name='flame' size={34} className='-mt-1 -mr-1' />
          </span>
          <span className='tabular block text-[34px] leading-none font-extrabold tracking-tight'>
            {a.streak} <span className='text-[15px] tracking-normal'>week{a.streak === 1 ? '' : 's'}</span>
          </span>
          <span className='mt-3 flex items-center gap-2'>
            <WeekDots orders={a.this_week.orders} target={a.target} small />
            <span className='text-muted-foreground text-xs font-semibold'>
              {a.at_risk
                ? 'On hold'
                : a.this_week.met
                  ? a.coupon.earned_rs > 0
                    ? `${rupees(a.coupon.earned_rs)} earned`
                    : 'Done'
                  : a.coupon.next_rs
                    ? `${a.this_week.needed} more for ${rupees(a.coupon.next_rs)}`
                    : `${a.this_week.needed} to start`}
            </span>
          </span>
        </Link>
        <Link href='/app/attendance#run' className='tile p-4'>
          <span className='flex items-start justify-between'>
            <span className='text-muted-foreground text-[13px] font-bold'>Daily Run</span>
            <Art name='trophy' size={34} className='-mt-1 -mr-1' />
          </span>
          <span className='tabular block text-[34px] leading-none font-extrabold tracking-tight'>
            {a.run.days} <span className='text-[15px] tracking-normal'>day{a.run.days === 1 ? '' : 's'}</span>
          </span>
          <span className='text-muted-foreground mt-3 block text-xs leading-tight font-semibold'>
            {a.run.days_to_next} more to {a.run.next_bonus.label}
          </span>
        </Link>
      </div>

      {a.streak === 0 && (
        <section className='tile p-4'>
          <h2 className='text-[17px] font-extrabold'>How the League works</h2>
          <div className='mt-3 space-y-3'>
            <WinRow art='flame' title={`${a.target} orders a week keep your streak`} reward={`Coupons grow from ${rupees(a.coupon_ladder[0].value_rs)} in week 2 to ${rupees(a.coupon_ladder.at(-1).value_rs)} from week 6.`} />
            <WinRow
              art='medal-gold'
              title={`${a.badges.map((b: any) => b.orders).join(', ').replace(/, (\d+)$/, ' and $1')} orders earn badges`}
              reward={`Each one makes Tiffin cheaper, up to ${a.badges.at(-1).tiffin_pct}% off.`}
            />
            <WinRow art='trophy' title='An order every day is a Daily Run' reward={`Bonuses at ${a.run.bonuses.map((b: any) => b.days).join(', ').replace(/, (\d+)$/, ' and $1')} days.`} />
          </div>
        </section>
      )}

      {wins.length > 0 && (
        <section className='tile p-4'>
          <h2 className='text-[17px] font-extrabold tracking-tight'>Your next order unlocks {wins.length > 1 ? `${wins.length} rewards` : 'a reward'}</h2>
          <div className='mt-2.5 space-y-1.5'>
            {wins.map(w => (
              <WinRow key={w.key} art={w.art} title={w.title} reward={w.reward} />
            ))}
          </div>
          <Button variant='brand' className='mt-3.5 h-12 w-full rounded-2xl text-[15px] font-bold' render={<Link href='/app/order' />}>
            Order now
          </Button>
        </section>
      )}

      {/* Tiffin */}
      <Link href='/app/tiffin' data-tour='tiffin' className='bg-primary promo-rings relative flex overflow-hidden rounded-[1.5rem] p-5 text-white'>
        <span className='relative z-10 min-w-0 flex-1'>
          <span className='block text-[13px] font-bold text-white/85'>Swiggy Tiffin</span>
          <span className='mt-1 block text-[21px] leading-[1.1] font-extrabold tracking-tight'>
            {ahead.length > 0
              ? `${ahead.length} meal${ahead.length > 1 ? 's' : ''} booked`
              : hostel
                ? 'Take leave from a bad mess meal'
                : 'Every meal of your week, one price'}
          </span>
          <span className='mt-1.5 block text-[13px] leading-snug text-white/90'>
            {ahead.length > 0 ? `Next: ${ahead[0].item_name}, ${ahead[0].day_name} ${ahead[0].slot_label.replace(':00', '')}.` : a.tiffin_pct > 0 ? `${a.badge.name} takes ${a.tiffin_pct}% off every meal.` : 'Two Tiffin meals complete your week.'}
          </span>
          <span className='text-primary mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-2 text-[13px] font-extrabold'>
            {ahead.length > 0 ? 'See your meals' : hostel ? 'Open the mess menu' : 'Plan my week'} <ArrowRight className='size-3.5' strokeWidth={2.6} />
          </span>
        </span>
        {ahead.length > 0 ? <DishTile name={dishArt(ahead[0].item_id, ahead[0].item_name)} size={108} className='relative z-10 self-center rounded-full' /> : <Art name='tiffin' size={124} className='relative z-10 -mr-2 self-center' />}
      </Link>

      {impact.data && hostel && <HostelBoard d={impact.data} />}

      <nav className='tile divide-y' aria-label='League'>
        <Row href='/app/rewards' art='bag' title='Rewards' sub={ready.length ? `${ready.length} ready, worth ${rupees(worth)}` : 'None waiting'} strong={ready.length > 0} tour='rewards' />
        <Row href='/app/wallet' art='tiffin' title='Tiffin wallet' sub={wallet.data ? `${rupees(wallet.data.available_rs)} available` : ' '} />
        <Row href='/app/orders' art='thali' title='Your orders' sub='Reorder in two taps' />
      </nav>
    </div>
  )
}

/** The road from the first order to Gold, with a medal at each badge. */
function BadgeLine({ a }: { a: any }) {
  const top = a.badges.at(-1).orders
  return (
    <div className='relative z-10 mt-5 mb-1' role='img' aria-label={`${a.streak_orders} orders in this streak`}>
      <div className='h-2 rounded-full bg-white/15'>
        <div className='h-full rounded-full bg-gradient-to-r from-[#ff8a3d] to-[#ff5200] transition-[width] duration-700' style={{ width: `${Math.min(100, (a.streak_orders / top) * 100)}%` }} />
      </div>
      <div className='relative mt-2 h-4'>
        {a.badges.map((b: any, i: number) => (
          <span
            key={b.key}
            className={cn('tabular absolute text-[11.5px] font-bold whitespace-nowrap', b.held ? 'text-white' : 'text-white/60', i === a.badges.length - 1 ? 'right-0' : '-translate-x-1/2')}
            style={i === a.badges.length - 1 ? undefined : { left: `${(b.orders / top) * 100}%` }}
          >
            {b.name} {b.orders}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Meal Leave, hostel by hostel: plates the mess did not have to cook this week. */
function HostelBoard({ d }: { d: any }) {
  const top = Math.max(1, ...d.hostels.map((h: any) => h.plates))
  return (
    <section className='tile p-4' data-tour='impact'>
      <SectionTitle>{d.total} mess plates saved this week</SectionTitle>
      <ol className='space-y-2.5'>
        {d.hostels.map((h: any) => (
          <li key={h.id} className='flex items-center gap-3 text-[13px]'>
            <span className={cn('w-[62px] shrink-0', h.mine ? 'font-extrabold' : 'text-muted-foreground font-semibold')}>{h.name}</span>
            <span className='bg-muted h-2.5 flex-1 overflow-hidden rounded-full'>
              <span className={cn('block h-full rounded-full transition-[width] duration-700', h.mine ? 'bg-primary' : 'bg-foreground/25')} style={{ width: `${(h.plates / top) * 100}%` }} />
            </span>
            <span className='tabular w-8 text-right font-extrabold'>{h.plates}</span>
          </li>
        ))}
      </ol>
      {d.most_left.length > 0 && (
        <p className='text-muted-foreground mt-3 text-[13px]'>
          Your hostel mostly took leave from <b className='text-foreground'>{d.most_left[0].dish}</b>. The mess cooked less of it.
        </p>
      )}
    </section>
  )
}

function Row({ href, art, title, sub, strong, tour }: { href: string; art: string; title: string; sub: string; strong?: boolean; tour?: string }) {
  return (
    <Link href={href} data-tour={tour} className='flex items-center gap-3 px-3.5 py-2.5'>
      <Art name={art} size={40} />
      <span className='flex-1'>
        <span className='block text-[14.5px] leading-tight font-extrabold'>{title}</span>
        <span className={cn('block text-[12.5px]', strong ? 'text-success font-bold' : 'text-muted-foreground')}>{sub}</span>
      </span>
      <ChevronRight className='text-muted-foreground size-5' />
    </Link>
  )
}
