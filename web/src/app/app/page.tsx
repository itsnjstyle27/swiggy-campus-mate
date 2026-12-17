'use client'

// Swiggy's home as a student would see it once the League ships: the usual services and restaurants,
// with the week's streak, tomorrow's mess menu and the next reward where they are useful.

import { useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { ArrowRight, ChevronRight, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'

import { tomorrow } from '@/components/app/alerts'
import { Art, DishTile } from '@/components/app/art'
import { MindRow, RestaurantCard } from '@/components/app/food-bits'
import { nextOrderWins, RewardMoment, WeekDots } from '@/components/app/league-bits'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { dishArt } from '@/lib/art'
import { useCart } from '@/lib/cart'
import { deadline, dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function Home() {
  const league = useApi<any>('/league')
  const me = useApi<any>('/me')
  const tiffin = useApi<any>('/tiffin')
  const nearby = useApi<any>('/food/nearby')
  const past = useApi<any[]>('/orders')
  const hostel = me.data?.living === 'hostel'
  const week = useApi<any>(hostel ? '/tiffin/leave/week?which=this' : null)

  if (league.loading && !league.data) return <LoadingBlock rows={4} className='p-4' />
  if (league.error) return <ErrorBlock message={league.error.message} onRetry={league.reload} />
  const a = league.data
  if (!a?.enrolled) return null
  const next = (tiffin.data?.ahead ?? []).find((m: any) => m.status !== 'skipped')

  return (
    <div>
      <RewardMoment rewards={a.rewards} />
      <Hero a={a} />
      <div className='space-y-8 px-4 pt-5 pb-8'>
        <Services hostel={hostel} pct={a.tiffin_pct} />
        {next ? <NextMeal m={next} /> : hostel ? <Mess week={week.data} /> : me.data && <PlanWeek />}
        <OrderAgain past={past.data ?? []} />
        <section>
          <SectionTitle>What’s on your mind?</SectionTitle>
          <MindRow />
        </section>
        <section>
          <SectionTitle>{nearby.data ? `${nearby.data.restaurants.length} restaurants near campus` : 'Restaurants near campus'}</SectionTitle>
          {nearby.error ? (
            <ErrorBlock message={nearby.error.message} onRetry={nearby.reload} />
          ) : !nearby.data ? (
            <LoadingBlock rows={3} />
          ) : (
            <div className='space-y-4'>
              {nearby.data.restaurants.map((r: any) => (
                <RestaurantCard key={r.id} r={r} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the orange top: search and this week */

function Hero({ a }: { a: any }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const wins = nextOrderWins(a)
  const needed = a.this_week.needed
  return (
    <section className='bg-primary relative overflow-hidden rounded-b-[2rem] px-4 pt-1 pb-4 text-white'>
      <form
        role='search'
        onSubmit={e => {
          e.preventDefault()
          router.push(`/app/order${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
        }}
        className='relative'
      >
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder='Search for rajma chawal'
          aria-label='Search Swiggy'
          maxLength={60}
          className='text-foreground placeholder:text-muted-foreground bg-card h-12 w-full rounded-2xl pr-11 pl-4 text-[15px] font-medium outline-none focus-visible:ring-4 focus-visible:ring-white/50'
        />
        <button type='submit' aria-label='Search' className='text-primary absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center'>
          <Search className='size-5' strokeWidth={2.6} />
        </button>
      </form>

      {a.at_risk ? (
        <Link href='/app/attendance#save' data-tour='save-streak' className='mt-4 flex items-center gap-2'>
          <span className='min-w-0 flex-1'>
            <span className='block text-[26px] leading-[1.05] font-extrabold tracking-tight'>Your <span className='whitespace-nowrap'>{a.at_risk.streak}-week</span> streak is on hold</span>
            <span className='mt-2 block text-[13.5px] leading-snug text-white/90'>You missed last week. Revive it by {deadline(a.at_risk.deadline)} to keep your {a.badge?.name ?? 'League'} badge.</span>
            <span className='text-primary mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-2 text-[13px] font-extrabold'>
              Save my streak <ArrowRight className='size-4' strokeWidth={2.6} />
            </span>
          </span>
          <Art name='flame' size={128} eager className='-mr-3 opacity-60 grayscale' />
        </Link>
      ) : (
        <Link href='/app/attendance' data-tour='hero' className='relative mt-3 flex items-center'>
          <span className='min-w-0 flex-1'>
            <span className='flex items-baseline gap-2'>
              <span className='tabular text-[64px] leading-none font-extrabold tracking-[-0.05em]'>{a.streak}</span>
              <span className='text-[19px] leading-tight font-extrabold'>week{a.streak === 1 ? '' : 's'}</span>
            </span>
            <span className='mt-2 flex items-center gap-2.5 text-[13.5px] font-semibold'>
              <WeekDots orders={a.this_week.orders} target={a.target} light />
              <span className='leading-tight'>
                {needed === 0 ? (
                  <>
                    This week
                    <br /> is done
                  </>
                ) : (
                  <>
                    {needed} order{needed > 1 ? 's' : ''} to go
                    <br /> this week
                  </>
                )}
              </span>
            </span>
          </span>
          <Art name='flame' size={150} eager className='glide -my-4 -mr-2 drop-shadow-[0_18px_18px_rgb(120_30_0/0.35)]' />
        </Link>
      )}

      {!a.at_risk && (
        <Link href={wins.length ? '/app/order' : '/app/attendance#run'} data-tour='wins' className='text-foreground bg-card relative mt-4 flex items-center gap-2.5 rounded-2xl p-3'>
          {wins.length > 0 ? (
            <>
              <span className='flex -space-x-4'>
                {wins.map(w => (
                  <Art key={w.key} name={w.art} size={46} eager />
                ))}
              </span>
              <span className='min-w-0 flex-1'>
                <span className='block text-[14px] leading-tight font-extrabold'>Your next order unlocks {wins.length > 1 ? `${wins.length} rewards` : 'a reward'}</span>
                <span className='text-muted-foreground mt-0.5 block text-xs leading-snug'>{wins.map(w => w.title).join(', ')}</span>
              </span>
            </>
          ) : (
            <>
              <Art name='trophy' size={46} eager />
              <span className='min-w-0 flex-1'>
                <span className='block text-[14px] leading-tight font-extrabold'>{a.run.days > 0 ? `Daily Run: ${a.run.days} day${a.run.days > 1 ? 's' : ''} in a row` : 'Start a Daily Run'}</span>
                <span className='text-muted-foreground mt-0.5 block text-xs leading-snug'>
                  {a.run.days_to_next} more to {a.run.next_bonus.label}
                  {a.run.ordered_today ? '. Today is done.' : a.run.days > 0 ? '. Order today to keep it.' : ''}
                </span>
              </span>
            </>
          )}
          <ChevronRight className='text-muted-foreground size-5 shrink-0' />
        </Link>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ the four ways in */

function Services({ hostel, pct }: { hostel: boolean; pct: number }) {
  return (
    <section aria-label='Swiggy services' className='grid grid-cols-2 gap-3'>
      <Service href='/app/order' title='Food' sub='From restaurants' art='biryani-chicken' />
      <Service href='/app/tiffin' title='Tiffin' sub={pct > 0 ? `${pct}% off with your badge` : hostel ? 'Skip a bad mess meal' : 'Your week, planned'} art='tiffin' isNew />
      <Service href='/app/instamart' title='Instamart' sub='In 12 minutes' art='im-bananas' />
      <Service href='/app/dineout' title='Dineout' sub='Tables near campus' art='pizza' />
    </section>
  )
}

function Service({ href, title, sub, art, isNew }: { href: string; title: string; sub: string; art: string; isNew?: boolean }) {
  return (
    <Link href={href} data-tour={`go-${title.toLowerCase()}`} className='tile relative h-[116px] overflow-hidden p-3.5 transition-transform active:scale-[0.98]'>
      <span className='flex items-center gap-1.5 text-[16px] leading-tight font-extrabold tracking-tight'>
        {title}
        {isNew && <span className='bg-primary rounded-md px-1.5 py-px text-[10px] font-extrabold text-white'>NEW</span>}
      </span>
      <span className='text-muted-foreground mt-0.5 block max-w-[96px] text-[12px] leading-snug'>{sub}</span>
      <Art name={art} size={98} eager className='absolute -right-3 -bottom-4' />
    </Link>
  )
}

/* ------------------------------------------------------------------ Tiffin, at the moment it helps */

function Mess({ week }: { week: any }) {
  const t = tomorrow(week)
  if (week?.menu_status === 'missing')
    return (
      <Link href='/app/tiffin' className='tile flex items-center gap-3 p-4'>
        <Art name='tiffin' size={64} />
        <span className='flex-1'>
          <span className='block text-[15px] font-extrabold'>This week’s mess menu is missing</span>
          <span className='text-muted-foreground block text-[13px]'>Add it once and your whole hostel can use it.</span>
        </span>
        <ChevronRight className='text-muted-foreground size-5' />
      </Link>
    )
  if (!t) return null
  return (
    <section>
      <SectionTitle action={<span className='text-muted-foreground text-xs font-semibold'>{week.hostel} mess</span>}>On the menu tomorrow</SectionTitle>
      <div className='tile overflow-hidden'>
        <ul className='divide-y'>
          {t.meals.map((m: any) => {
            const skip = m.likely_skip && !m.booked
            return (
              <li key={m.key} className='flex items-start gap-3 px-4 py-3'>
                <span className='text-muted-foreground w-12 shrink-0 pt-px text-[13px] font-bold capitalize'>{m.meal}</span>
                <span className='min-w-0 flex-1'>
                  <span className='block text-[14px] leading-snug font-semibold'>{m.dishes.join(', ')}</span>
                  {m.booked ? (
                    <span className='text-success mt-0.5 block text-xs font-bold'>On leave: {m.booked.item_name}</span>
                  ) : (
                    skip && <span className='text-primary mt-0.5 block text-xs font-bold'>{m.disliked.length ? `You don’t eat ${m.disliked.join(' or ')}` : m.reasons[0]}</span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
        <Link href='/app/tiffin' data-tour='take-leave' className='bg-accent flex items-center gap-2 px-4 py-2.5'>
          <Art name='tiffin' size={38} />
          <span className='flex-1 text-[13px] leading-snug'>
            <b>{t.bad ? `Take leave from ${t.bad.meal}` : 'Keep the mess, skip the bad days'}</b>
            <span className='text-muted-foreground block text-xs'>{t.bad ? `Closes ${dayTime(t.bad.cutoff)}` : 'See the whole week'}</span>
          </span>
          <ChevronRight className='text-primary size-5' strokeWidth={2.6} />
        </Link>
      </div>
    </section>
  )
}

function NextMeal({ m }: { m: any }) {
  return (
    <section>
      <SectionTitle>Your next Tiffin meal</SectionTitle>
      <Link href='/app/tiffin' className='tile flex items-center gap-3.5 p-3'>
        <DishTile name={dishArt(m.item_id, m.item_name)} size={84} />
        <span className='min-w-0 flex-1'>
          <span className='block text-[15px] leading-snug font-extrabold'>{m.item_name}</span>
          <span className='text-muted-foreground block text-[13px]'>{m.restaurant_name}</span>
          <span className='text-success mt-1 block text-[13px] font-bold'>
            {m.day_name}, {m.slot_label.replace(':00', '')} at your gate
          </span>
        </span>
        <ChevronRight className='text-muted-foreground size-5' />
      </Link>
    </section>
  )
}

function PlanWeek() {
  return (
    <Link href='/app/tiffin' className='promo-rings relative flex items-center overflow-hidden rounded-[1.25rem] bg-[#1e1f24] p-4 text-white'>
      <span className='relative z-10 min-w-0 flex-1'>
        <span className='block text-[18px] leading-tight font-extrabold tracking-tight'>Every meal of your week, one price</span>
        <span className='mt-1 block text-[13px] text-white/75'>No mess? Pick a partner, a menu and a time.</span>
        <span className='mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-extrabold text-[#1e1f24]'>
          Plan my week <ArrowRight className='size-3.5' strokeWidth={2.6} />
        </span>
      </span>
      <Art name='tiffin' size={112} className='relative z-10 -mr-1' />
    </Link>
  )
}

/* ------------------------------------------------------------------ order again */

function OrderAgain({ past }: { past: any[] }) {
  const cart = useCart()
  const seen = new Set<string>()
  const usual = past
    .flatMap(o => o.items.map((i: any) => ({ ...i, restaurant_id: o.restaurant_id, restaurant_name: o.restaurant_name })))
    .filter(i => i.id && i.price && !seen.has(i.id) && seen.add(i.id))
    .slice(0, 6)
  if (!usual.length) return null
  return (
    <section>
      <SectionTitle
        action={
          <Link href='/app/orders' className='text-primary text-[13px] font-bold'>
            All orders
          </Link>
        }
      >
        Order again
      </SectionTitle>
      <div className='no-scrollbar snap-row -mx-4 flex gap-3 overflow-x-auto px-4 pb-1'>
        {usual.map(i => {
          const inCart = cart.qty(i.id) > 0
          return (
            <div key={i.id} className='tile relative w-[148px] shrink-0 snap-start p-2'>
              <Link href={`/app/restaurant/${i.restaurant_id}`} className='block'>
                <DishTile name={dishArt(i.id, i.name)} size={132} className='rounded-2xl' />
                <span className='mt-2 line-clamp-2 block min-h-[2.4em] px-1 text-[13.5px] leading-tight font-bold'>{i.name}</span>
                <span className='text-muted-foreground block truncate px-1 text-[11.5px]'>{i.restaurant_name}</span>
              </Link>
              <div className='mt-1 flex items-center justify-between pl-1'>
                <span className='tabular text-[14px] font-extrabold'>{rupees(i.price / i.quantity)}</span>
                <button
                  type='button'
                  aria-label={`Add ${i.name}`}
                  onClick={() => {
                    cart.add({ id: i.id, name: i.name, price: i.price / i.quantity, isVeg: !/chicken|mutton|egg|fish/i.test(i.name), restaurantId: i.restaurant_id, restaurantName: i.restaurant_name })
                    if (!cart.restaurant || cart.restaurant.id === i.restaurant_id) toast.success(`${i.name} added`)
                  }}
                  className={cn('grid size-8 place-items-center rounded-full', inCart ? 'bg-success text-white' : 'bg-success/12 text-success')}
                >
                  <Plus className='size-[18px]' strokeWidth={3} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
