import Link from 'next/link'

import { ArrowRight, Award, Bike, Camera, HandHeart, LayoutDashboard, ShieldCheck, Sparkles } from 'lucide-react'

import { Brand } from '@/components/app/brand'
import { Button } from '@/components/ui/button'

const STEPS = [
  { icon: Camera, title: 'Snap the mess menu', body: 'One photo from anyone in the hostel. Claude reads the week into a menu everyone can correct.' },
  { icon: Sparkles, title: 'See the meals you’d skip', body: 'A model trained on dish ratings and your dislikes flags 2–3 meals a week, with the reasons.' },
  { icon: Bike, title: 'Get a ₹99–149 meal at the gate', body: 'Partner restaurants within 3 km, batched into 1 pm, 8 pm and 10 pm gate drops. Skip before cut-off and pay nothing.' }
]

export default function Landing() {
  return (
    <div className='min-h-dvh'>
      <header className='mx-auto flex max-w-6xl items-center justify-between px-5 py-5'>
        <Brand />
        <nav className='flex items-center gap-2'>
          <Button variant='ghost' render={<Link href='/ops' />}>
            Ops console
          </Button>
          <Button variant='brand' render={<Link href='/app' />}>
            Open the app
          </Button>
        </nav>
      </header>

      <main>
        <section className='mx-auto grid max-w-6xl items-center gap-10 px-5 pt-10 pb-16 lg:grid-cols-[1.1fr_1fr] lg:pt-16'>
          <div>
            <p className='bg-accent text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold'>
              <ShieldCheck className='size-3.5' /> For hostel students · Swiggy FFT 2.0 prototype
            </p>
            <h1 className='mt-4 text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl'>
              Skip the mess meal.
              <br />
              <span className='text-primary'>Keep the streak.</span>
            </h1>
            <p className='text-muted-foreground mt-4 max-w-lg text-lg'>
              Mess Shield swaps the 2–3 hostel meals you&apos;d skip anyway for an affordable gate-delivered meal. Swiggy Attendance rewards showing up twice a week with
              badges and bigger discounts.
            </p>
            <div className='mt-7 flex flex-wrap gap-3'>
              <Button variant='brand' size='lg' className='h-12 px-6 text-base' render={<Link href='/app' />}>
                Try it as a student <ArrowRight />
              </Button>
              <Button variant='outline' size='lg' className='h-12 px-6 text-base' render={<Link href='/ops' />}>
                <LayoutDashboard /> See the ops side
              </Button>
            </div>
            <p className='text-muted-foreground mt-4 text-xs'>Demo personas are ready to go. No sign-up, no payment, nothing is really ordered.</p>
          </div>

          <div className='relative mx-auto w-full max-w-sm'>
            <div className='bg-card rounded-[28px] border p-5 shadow-2xl'>
              <p className='text-muted-foreground text-xs font-semibold'>Hostel 4 · this week</p>
              <p className='mt-1 text-xl font-extrabold'>2 meals you&apos;ll probably skip</p>
              {[
                { d: 'Thu lunch', m: 'Tinda masala, Dal, Rice', p: 90, r: 'Masala Dosa Combo · ₹99' },
                { d: 'Sat dinner', m: 'Lauki chana, Roti, Kheer', p: 78, r: 'Paneer Kathi Roll · ₹112' }
              ].map(x => (
                <div key={x.d} className='mt-3 rounded-2xl border p-3'>
                  <div className='flex items-center justify-between text-sm'>
                    <b>{x.d}</b>
                    <span className='text-destructive text-xs font-bold'>{x.p}% skip</span>
                  </div>
                  <p className='text-muted-foreground text-xs line-through'>{x.m}</p>
                  <p className='text-success mt-1 text-sm font-semibold'>→ {x.r}</p>
                </div>
              ))}
              <div className='bg-muted mt-4 flex items-center gap-3 rounded-2xl p-3'>
                <Award className='size-8 text-[#8a5527]' />
                <div className='text-sm'>
                  <b>7-week streak · Bronze</b>
                  <p className='text-muted-foreground text-xs'>One more week to Silver: 10% off</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className='bg-card border-y'>
          <div className='mx-auto grid max-w-6xl gap-6 px-5 py-14 md:grid-cols-3'>
            {STEPS.map((s, i) => (
              <div key={s.title}>
                <span className='bg-accent text-primary grid size-11 place-items-center rounded-2xl'>
                  <s.icon className='size-5' />
                </span>
                <p className='text-muted-foreground mt-4 text-xs font-bold'>Step {i + 1}</p>
                <h2 className='mt-1 text-lg font-bold'>{s.title}</h2>
                <p className='text-muted-foreground mt-1 text-sm'>{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className='mx-auto grid max-w-6xl gap-5 px-5 py-14 md:grid-cols-3'>
          <div className='md:col-span-1'>
            <h2 className='text-2xl font-extrabold tracking-tight'>Swiggy Attendance</h2>
            <p className='text-muted-foreground mt-2 text-sm'>Two orders a week keeps the streak. Orders of ₹149+ and every Mess Shield meal count.</p>
          </div>
          {[
            { icon: HandHeart, t: 'Proxy', b: 'Busy week? Borrow one order from your streak partner, once a week.' },
            { icon: ShieldCheck, t: 'Backlog', b: 'Missed one? Save it within 7 days by trying a new restaurant or bringing a friend.' }
          ].map(x => (
            <div key={x.t} className='bg-card rounded-2xl border p-5'>
              <x.icon className='text-primary size-5' />
              <p className='mt-3 font-bold'>{x.t}</p>
              <p className='text-muted-foreground mt-1 text-sm'>{x.b}</p>
            </div>
          ))}
          <div className='bg-card rounded-2xl border p-5 md:col-span-3'>
            <div className='grid gap-4 sm:grid-cols-3'>
              {[
                { n: 'Bronze', w: '4 weeks', p: '+5% off Mess Shield · ₹50 Instamart' },
                { n: 'Silver', w: '8 weeks', p: '+10% off · ₹100 Dineout' },
                { n: 'Gold', w: '12 weeks', p: '+15% off · first pick · 3 Backlogs · ₹150 Dineout' }
              ].map(b => (
                <div key={b.n}>
                  <p className='font-bold'>
                    {b.n} <span className='text-muted-foreground text-sm font-medium'>· {b.w}</span>
                  </p>
                  <p className='text-muted-foreground text-sm'>{b.p}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className='text-muted-foreground mx-auto max-w-6xl border-t px-5 py-8 text-xs'>
        Student prototype for Swiggy FFT 2.0. Restaurants, students and numbers are simulated. Not affiliated with or approved by Swiggy; do not share publicly.
      </footer>
    </div>
  )
}
