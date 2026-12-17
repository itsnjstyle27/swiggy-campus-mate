import Image from 'next/image'
import Link from 'next/link'

import { ArrowRight, Check, Play } from 'lucide-react'

import { Art } from '@/components/app/art'
import { Brand } from '@/components/app/brand'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Same values as backend/app/domain/rules.py.
const LADDER = [
  ['Week 2', 15],
  ['Week 3', 20],
  ['Week 4', 25],
  ['Week 5', 30],
  ['Week 6 on', 35]
] as const
const BADGES = [
  { art: 'medal-bronze', name: 'Bronze', at: '5 orders', gets: '₹30 Instamart coupon', off: '3% off Tiffin' },
  { art: 'medal-silver', name: 'Silver', at: '15 orders', gets: '₹60 Instamart coupon', off: '5% off Tiffin' },
  { art: 'medal-gold', name: 'Gold', at: '25 orders', gets: '₹120 Dineout cash', off: '7% off Tiffin' }
]
const RUN = [
  { art: 'trophy', day: 'Day 10', gets: '₹50 special coupon' },
  { art: 'bag', day: 'Day 20', gets: 'Free order up to ₹120' },
  { art: 'gift', day: 'Day 30', gets: '₹200 gift card' }
]
const LEAVE = [
  'One student adds the weekly mess menu. The whole hostel shares it.',
  'You tap the meals you want leave from, such as Monday’s lauki.',
  'You pick replacements within your budget and book them together.',
  'Restaurants and the mess both get the count the night before, so less food is wasted.'
]
const CONNECT = [
  { art: 'flame', text: 'Two Tiffin meals complete your week and keep your streak alive.' },
  { art: 'trophy', text: 'Each Tiffin day counts towards your Daily Run.' },
  { art: 'medal-gold', text: 'Every badge makes Tiffin cheaper.' }
]

const JOURNEY = [
  { shot: 'restaurant', title: 'Pick a dish', text: 'Every menu and price comes through Swiggy’s Food MCP tools.', alt: 'A restaurant menu with photos, prices and an Add button on each dish' },
  {
    shot: 'cart',
    title: 'See what it earns',
    text: 'Last week’s coupon comes off, and the rewards show before paying.',
    alt: 'The cart with a streak coupon applied and the rewards this order earns'
  },
  { shot: 'earned', title: 'Win the rewards', text: 'A streak week, a Silver badge and a 10-day Run from one order.', alt: 'Streak week 5, the Silver badge and a 10-day Run, earned together' },
  { shot: 'track', title: 'Meet it at the gate', text: 'Live tracking on the campus map, down to the hostel’s own gate.', alt: 'An order on its way to the hostel gate on a campus map' }
]
const MCP = [
  { tool: 'search_restaurants, search_menu, get_restaurant_menu', use: 'Food search, replacements for mess meals, Tiffin menus and the new restaurants a Backlog asks for' },
  { tool: 'update_food_cart, get_food_cart, flush_food_cart', use: 'The price of an order, and a check that each Tiffin dish is in stock at that price' },
  { tool: 'get_addresses', use: 'The delivery address, when a real account is connected' }
]
const CONSOLE = [
  ['/ops/night-before', 'Night-before counts'],
  ['/ops/forecast', 'Demand forecast'],
  ['/ops/drops', 'Gate drops'],
  ['/ops/pilot', 'Simulated pilot'],
  ['/ops/mcp', 'MCP call log']
] as const

/** A real screen of the app, captured from the running prototype. */
function Screen({ name, alt, className, eager }: { name: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <span className={cn('block shrink-0 overflow-hidden rounded-[2.4rem] border-[9px] border-[#14161b] bg-[#14161b] shadow-[0_40px_60px_-24px_rgb(2_6_12/0.45)]', className)}>
      <Image src={`/shots/${name}.webp`} alt={alt} width={640} height={1354} priority={eager} unoptimized className='block h-auto w-full rounded-[1.9rem]' />
    </span>
  )
}

export default function Landing() {
  return (
    <div className='bg-background min-h-dvh overflow-x-clip'>
      <section className='bg-primary promo-rings relative overflow-hidden text-white'>
        <header className='relative z-10 mx-auto flex max-w-6xl 3xl:max-w-[1400px] items-center justify-between gap-3 px-5 py-5'>
          <Brand sub={false} onBrand />
          <nav className='flex items-center gap-5 text-[15px] font-bold'>
            <Link href='/ops' className='hidden underline-offset-4 hover:underline sm:inline'>
              Swiggy’s side
            </Link>
            <Link href='/app/start' className='underline-offset-4 hover:underline'>
              Open the app
            </Link>
          </nav>
        </header>

        <div className='relative z-10 mx-auto grid max-w-6xl 3xl:max-w-[1400px] gap-10 px-5 pt-8 lg:min-h-[min(calc(100dvh-72px),820px)] lg:grid-cols-[1.1fr_1fr] lg:pt-8'>
          <div className='lg:self-center lg:pb-16'>
            <h1 className='text-[46px] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance sm:text-[72px] 3xl:text-[88px]'>Order regularly. Eat well. Win the League.</h1>
            <p className='mt-6 max-w-lg text-lg leading-snug text-white/95 sm:text-xl'>
              Hostel students pay for dinner before they open Swiggy. Attendance makes ordering a habit. Tiffin gives them good, planned meals at a clear price.
            </p>
            <div className='mt-8 flex flex-wrap gap-3'>
              <Link href='/app?demo=1' className='text-primary inline-flex h-14 items-center gap-2.5 rounded-2xl bg-white px-7 text-[17px] font-extrabold transition-transform hover:scale-[1.02]'>
                <Play className='size-5 fill-current' /> Play the demo
              </Link>
              <Link href='/app/start' className='inline-flex h-14 items-center gap-2 rounded-2xl border-2 border-white/50 px-6 text-[17px] font-extrabold hover:bg-white/12'>
                Try it yourself
              </Link>
            </div>
            <p className='mt-4 text-[15px] text-white/90'>Five short stories, played in the working app.</p>
          </div>

          <div className='relative mx-auto h-[420px] w-full max-w-[440px] sm:h-[520px] lg:h-auto lg:max-w-[500px] 3xl:max-w-[620px]'>
            <Screen name='home' eager alt='Swiggy home with a 4-week streak and the three rewards the next order unlocks' className='absolute top-0 left-0 w-[58%] -rotate-3' />
            <Screen name='earned' eager alt='One order completes streak week 5, the Silver badge and a 10-day Run' className='absolute top-14 right-0 w-[58%] rotate-3' />
          </div>
        </div>
      </section>

      <main>
        <section className='mx-auto max-w-6xl 3xl:max-w-[1400px] px-5 py-16 sm:py-20' aria-labelledby='problem'>
          <h2 id='problem' className='max-w-2xl text-[32px] leading-[1.05] font-extrabold tracking-tight text-balance sm:text-[44px]'>
            Dinner is already paid for. Ordering has to earn its place.
          </h2>
          <dl className='mt-10 grid gap-8 sm:grid-cols-3'>
            {[
              ['₹20,000', 'goes to the mess every semester at ABV-IIITM'],
              ['₹161', 'a day is what that mess fee works out to'],
              ['₹220 to ₹230', 'is an average delivery order, so students order only now and then']
            ].map(([n, t]) => (
              <div key={n} className='border-t-2 pt-4'>
                <dt className='tabular text-[34px] leading-none font-extrabold tracking-tight sm:text-[40px]'>{n}</dt>
                <dd className='text-muted-foreground mt-2.5 text-[16px] leading-snug'>{t}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className='bg-accent' aria-labelledby='journey'>
          <div className='mx-auto max-w-6xl py-16 sm:py-20 3xl:max-w-[1400px]'>
            <div className='px-5'>
              <h2 id='journey' className='text-[32px] leading-[1.05] font-extrabold tracking-tight text-balance sm:text-[44px]'>
                One order, from the menu to the gate
              </h2>
              <p className='text-muted-foreground mt-4 max-w-xl text-lg leading-snug'>These are screens from the working app, not mock-ups.</p>
            </div>
            <ol className='no-scrollbar mt-10 flex snap-x scroll-px-5 gap-6 overflow-x-auto px-5 pb-12 lg:grid lg:grid-cols-4 lg:gap-8 lg:overflow-visible lg:pb-0'>
              {JOURNEY.map((j, i) => (
                <li key={j.shot} className='w-[240px] shrink-0 snap-start lg:w-auto'>
                  <Screen name={j.shot} alt={j.alt} />
                  <h3 className='mt-7 flex items-center gap-2.5 text-[20px] font-extrabold tracking-tight'>
                    <span className='bg-primary grid size-7 shrink-0 place-items-center rounded-full text-sm text-white'>{i + 1}</span>
                    {j.title}
                  </h3>
                  <p className='text-muted-foreground mt-1.5 text-[16px] leading-snug'>{j.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className='bg-card' aria-labelledby='attendance'>
          <div className='mx-auto max-w-6xl 3xl:max-w-[1400px] px-5 py-16 sm:py-20'>
            <div className='grid items-center gap-12 lg:grid-cols-[1fr_300px]'>
              <div>
                <h2 id='attendance' className='text-[36px] leading-none font-extrabold tracking-tight sm:text-[52px]'>
                  Swiggy Attendance
                </h2>
                <p className='text-muted-foreground mt-4 max-w-xl text-lg leading-snug'>Place 2 orders a week to keep your streak alive. The target never rises, but the coupon does.</p>
                <ol className='mt-9 grid max-w-2xl grid-cols-5 items-end gap-2 sm:gap-3' aria-label='Coupon for each streak week'>
                  {LADDER.map(([week, value], i) => (
                    <li key={week} className='text-center'>
                      <p className='tabular text-[22px] font-extrabold tracking-tight sm:text-[32px]'>₹{value}</p>
                      <div className={cn('mt-1.5 rounded-t-2xl', i === 4 ? 'bg-primary' : 'bg-[#ffc9ad] dark:bg-[#7a3415]')} style={{ height: 34 + i * 26 }} />
                      <p className='text-muted-foreground mt-2 text-xs font-bold sm:text-[15px]'>{week}</p>
                    </li>
                  ))}
                </ol>
              </div>
              <Screen name='attendance' alt='The Attendance screen: a 4-week streak, the coupon ladder and a 9-day Run' className='mx-auto w-[270px] lg:w-full' />
            </div>

            <ul className='mt-16 grid gap-8 sm:grid-cols-3'>
              {BADGES.map(b => (
                <li key={b.name} className='flex items-center gap-4 sm:block sm:text-center'>
                  <Art name={b.art} size={150} className='max-sm:!size-24 sm:mx-auto' />
                  <p className='text-[16px] leading-snug'>
                    <b className='block text-[24px] leading-tight font-extrabold tracking-tight'>{b.name}</b>
                    <span className='text-muted-foreground block'>{b.at} in your streak</span>
                    <span className='mt-1.5 block font-bold'>
                      {b.gets}, {b.off}
                    </span>
                  </p>
                </li>
              ))}
            </ul>

            <div className='mt-16 grid gap-5 lg:grid-cols-[1.2fr_1fr]'>
              <div className='bg-background rounded-[2rem] p-6 sm:p-8'>
                <h3 className='text-[26px] font-extrabold tracking-tight'>Daily Run</h3>
                <p className='text-muted-foreground mt-1 text-[16px]'>Order every day without a gap. Miss one and only the Run restarts.</p>
                <ul className='mt-6 grid grid-cols-3 gap-3 text-center'>
                  {RUN.map(r => (
                    <li key={r.day}>
                      <Art name={r.art} size={112} className='mx-auto max-sm:!size-20' />
                      <p className='mt-2 text-[18px] font-extrabold'>{r.day}</p>
                      <p className='text-muted-foreground text-[14px] leading-snug'>{r.gets}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div className='flex flex-col justify-center gap-7 rounded-[2rem] bg-[#1e1f24] p-6 text-white sm:p-8'>
                <div>
                  <h3 className='text-[22px] font-extrabold tracking-tight'>Short by one? Proxy</h3>
                  <p className='mt-1 text-[16px] leading-snug text-white/80'>Once a week, borrow an order from one verified friend. It comes off their count.</p>
                </div>
                <div>
                  <h3 className='text-[22px] font-extrabold tracking-tight'>Missed a week? Backlog</h3>
                  <p className='mt-1 text-[16px] leading-snug text-white/80'>Twice per streak, revive it: order from a restaurant you’ve never tried, or bring a friend who joins and orders.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className='mx-auto max-w-6xl 3xl:max-w-[1400px] px-5 py-16 sm:py-20' aria-labelledby='tiffin'>
          <div className='flex items-center gap-4'>
            <div className='flex-1'>
              <h2 id='tiffin' className='text-[36px] leading-none font-extrabold tracking-tight sm:text-[52px]'>
                Swiggy Tiffin
              </h2>
              <p className='text-muted-foreground mt-4 max-w-xl text-lg leading-snug'>
                Choose a partner restaurant, your menu and your delivery time. Skip a meal before 9 pm the night before and you don’t pay for it.
              </p>
            </div>
            <Art name='tiffin' size={190} className='hidden sm:block' />
          </div>

          <div className='mt-10 grid gap-5 lg:grid-cols-2'>
            <article className='bg-primary promo-rings relative overflow-hidden rounded-[2rem] p-6 text-white sm:p-8'>
              <h3 className='text-[30px] leading-tight font-extrabold tracking-tight'>Meal Leave</h3>
              <p className='mt-1 max-w-sm text-[16px] leading-snug'>For hostel students who keep the mess and replace only its bad meals.</p>
              <ol className='relative z-10 mt-6 space-y-3.5 text-[16px] leading-snug'>
                {LEAVE.map((x, i) => (
                  <li key={x} className='flex gap-3'>
                    <span className='text-primary grid size-7 shrink-0 place-items-center rounded-full bg-white text-sm font-extrabold'>{i + 1}</span>
                    <span className='pt-0.5'>{x}</span>
                  </li>
                ))}
              </ol>
              <Screen name='leave' alt='Picking partner meals to replace two mess dinners' className='mx-auto mt-9 -mb-[230px] w-[270px]' />
            </article>
            <article className='bg-card relative overflow-hidden rounded-[2rem] p-6 shadow-[0_8px_32px_-16px_#02060c26] sm:p-8'>
              <h3 className='text-[30px] leading-tight font-extrabold tracking-tight'>Full Tiffin</h3>
              <p className='text-muted-foreground mt-1 max-w-sm text-[16px] leading-snug'>For day scholars, PG residents and students without a mess, who plan every meal of the week.</p>
              <ul className='mt-6 space-y-3.5 text-[16px] leading-snug'>
                {['One partner kitchen, seven days of lunch and dinner.', 'One clear weekly or monthly price.', 'Change any dish at the same price.', 'Skip in time and that meal isn’t charged.'].map(
                  x => (
                    <li key={x} className='flex gap-3'>
                      <span className='bg-success grid size-7 shrink-0 place-items-center rounded-full text-white'>
                        <Check className='size-4' strokeWidth={3.5} />
                      </span>
                      <span className='pt-0.5'>{x}</span>
                    </li>
                  )
                )}
              </ul>
              <Screen
                name='plan'
                alt='A week of meals from one partner kitchen at one price'
                className='mx-auto mt-9 -mb-[230px] w-[270px] lg:absolute lg:top-[19.5rem] lg:left-1/2 lg:mt-0 lg:-translate-x-1/2'
              />
            </article>
          </div>

          <ul className='mt-12 grid gap-6 sm:grid-cols-3'>
            {CONNECT.map(c => (
              <li key={c.text} className='flex items-center gap-4'>
                <Art name={c.art} size={72} />
                <p className='text-[17px] leading-snug font-bold'>{c.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className='bg-card' aria-labelledby='console'>
          <div className='mx-auto max-w-6xl px-5 py-16 sm:py-20 3xl:max-w-[1400px]'>
            <h2 id='console' className='max-w-2xl text-[32px] leading-[1.05] font-extrabold tracking-tight text-balance sm:text-[44px]'>
              Swiggy sees the same campus from the other side
            </h2>
            <p className='text-muted-foreground mt-4 max-w-2xl text-lg leading-snug'>
              A console for the operations team: what each kitchen cooks tomorrow, how orders group at each gate, and what the rewards cost.
            </p>
            <ul className='mt-6 flex flex-wrap gap-2.5'>
              {CONSOLE.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className='hover:border-primary hover:text-primary inline-flex h-11 items-center rounded-full border-2 px-4 text-[15px] font-bold transition-colors'>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href='/ops' aria-label='Open Swiggy’s console' className='mt-9 block overflow-hidden rounded-2xl border shadow-[0_40px_80px_-40px_rgb(2_6_12/0.4)]'>
              <span aria-hidden className='bg-muted flex h-9 items-center gap-1.5 px-4'>
                {[0, 1, 2].map(i => (
                  <span key={i} className='bg-foreground/15 size-2.5 rounded-full' />
                ))}
              </span>
              <Image src='/shots/ops.webp' alt='The console’s overview: orders, streaks and Tiffin meals on campus today' width={2000} height={1188} unoptimized className='block h-auto w-full' />
            </Link>

            <div className='mt-16 grid gap-x-14 gap-y-6 lg:grid-cols-[1fr_1.5fr]'>
              <div>
                <h3 className='text-[28px] leading-tight font-extrabold tracking-tight text-balance'>Built for Swiggy’s MCP servers</h3>
                <p className='text-muted-foreground mt-3 text-[16px] leading-snug'>
                  The demo uses a local simulator with the same tool names and replies. Order and payment tools are blocked in the code, so nothing real can be bought.
                </p>
              </div>
              <dl>
                {MCP.map(m => (
                  <div key={m.tool} className='border-t py-4 last:border-b'>
                    <dt className='font-mono text-[14px] font-semibold break-words'>{m.tool}</dt>
                    <dd className='text-muted-foreground mt-1 text-[16px] leading-snug'>{m.use}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <section className='bg-[#1e1f24] text-white' aria-labelledby='swiggy'>
          <div className='mx-auto grid max-w-6xl 3xl:max-w-[1400px] items-center gap-10 px-5 py-16 sm:py-20 lg:grid-cols-[1.15fr_1fr]'>
            <div>
              <h2 id='swiggy' className='text-[32px] leading-[1.05] font-extrabold tracking-tight text-balance sm:text-[44px]'>
                The rewards are paid for by the extra orders
              </h2>
              <p className='mt-5 max-w-xl text-lg leading-snug text-white/85'>
                One extra order brings Swiggy about ₹17. If students use 70% of what they earn, every type of student in our model costs less than that per extra order.
              </p>
              <Button variant='brand' className='mt-8 h-14 rounded-2xl px-7 text-[17px] font-extrabold' render={<Link href='/ops/economics' />}>
                Check the numbers <ArrowRight className='size-5' />
              </Button>
            </div>
            <div className='overflow-x-auto'>
              <table className='w-full text-left text-[16px]'>
                <caption className='pb-3 text-left text-[15px] text-white/75'>One student, over the whole period</caption>
                <thead>
                  <tr className='border-b border-white/20 text-[14px] text-white/75'>
                    <th className='py-2.5 pr-3 font-bold'>Orders</th>
                    <th className='py-2.5 pr-3 text-right font-bold'>Swiggy earns</th>
                    <th className='py-2.5 text-right font-bold'>Rewards cost</th>
                  </tr>
                </thead>
                <tbody className='tabular'>
                  {[
                    ['2 a week, 10 weeks', 260, 248],
                    ['3 a week, 10 weeks', 433, 332],
                    ['Every day, 30 days', 476, 469]
                  ].map(([k, earns, cost]) => (
                    <tr key={k} className='border-b border-white/12'>
                      <td className='py-4 pr-3 font-bold'>{k}</td>
                      <td className='py-4 pr-3 text-right text-[22px] font-extrabold text-[#7fe0b4]'>₹{earns}</td>
                      <td className='py-4 text-right text-[22px] font-extrabold'>₹{cost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className='mx-auto flex max-w-6xl 3xl:max-w-[1400px] flex-col items-center px-5 py-16 text-center sm:py-24'>
          <Art name='trophy' size={170} />
          <h2 className='mt-4 max-w-2xl text-[36px] leading-[1.02] font-extrabold tracking-tight text-balance sm:text-[56px]'>See one order win three rewards</h2>
          <Button variant='brand' className='mt-8 h-14 rounded-2xl px-8 text-[17px] font-extrabold' render={<Link href='/app?demo=1' />}>
            <Play className='size-5 fill-current' /> Play the demo
          </Button>
        </section>
      </main>

      <footer className='text-muted-foreground mx-auto max-w-6xl 3xl:max-w-[1400px] border-t px-5 py-8 text-[13px] leading-relaxed'>
        Student prototype for Food for Thought 2.0. Students, restaurants and numbers are simulated, and no order or payment is real. Not affiliated with or approved by Swiggy. Please don’t share it
        publicly.
      </footer>
    </div>
  )
}
