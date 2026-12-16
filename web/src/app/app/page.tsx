'use client'

// Swiggy's home, as a hostel student would see it once Campus ships: the usual Food / Instamart / Dineout
// entry points, plus a Campus tile and a row of banners that carry Mess Shield and Attendance.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import {
  AlertTriangle,
  ArrowRight,
  CakeSlice,
  CookingPot,
  Croissant,
  Drumstick,
  EggFried,
  Pizza,
  Salad,
  Sandwich,
  Search,
  ShieldCheck,
  ShoppingBasket,
  Soup,
  UtensilsCrossed,
  type LucideIcon
} from 'lucide-react'

import { BadgeCelebration } from '@/components/app/attendance-bits'
import { BadgeBanner, NewTag, ShieldBanner, StreakBanner } from '@/components/app/promo'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { deadline, relative } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const MIND: { label: string; q: string; icon: LucideIcon; tint: string }[] = [
  { label: 'Biryani', q: 'Biryani', icon: CookingPot, tint: 'bg-[#fff1e8] text-[#c2410c]' },
  { label: 'Pizza', q: 'Pizza', icon: Pizza, tint: 'bg-[#fdecec] text-[#b91c1c]' },
  { label: 'Dosa', q: 'Dosa', icon: EggFried, tint: 'bg-[#fef7e0] text-[#a16207]' },
  { label: 'Rolls', q: 'Rolls', icon: Sandwich, tint: 'bg-[#eef6ee] text-[#15803d]' },
  { label: 'Thali', q: 'Thali', icon: Soup, tint: 'bg-[#f1effd] text-[#6d28d9]' },
  { label: 'Chicken', q: 'Chicken', icon: Drumstick, tint: 'bg-[#fdf0e7] text-[#9a3412]' },
  { label: 'Salads', q: 'Salad', icon: Salad, tint: 'bg-[#ecf8f1] text-[#047857]' },
  { label: 'Desserts', q: 'Dessert', icon: CakeSlice, tint: 'bg-[#fdeef5] text-[#be185d]' },
  { label: 'Breakfast', q: 'Paratha', icon: Croissant, tint: 'bg-[#fff6e5] text-[#b45309]' }
]

export default function Home() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const att = useApi<any>('/attendance')
  const week = useApi<any>('/mess-shield/week?which=this')
  const upcoming = useApi<any[]>('/mess-shield/upcoming')

  if (att.loading && !att.data) return <LoadingBlock rows={4} />
  if (att.error) return <ErrorBlock message={att.error.message} onRetry={att.reload} />
  const a = att.data
  if (!a?.enrolled) return null

  const booked = (upcoming.data ?? []).filter(m => m.status === 'scheduled' || m.status === 'locked').length
  const flagged = week.data?.flagged?.length ?? 0

  return (
    <div className='space-y-6'>
      <BadgeCelebration rewards={a.rewards} />

      <form
        role='search'
        onSubmit={e => {
          e.preventDefault()
          router.push(`/app/order${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
        }}
        className='relative'
      >
        <Search className='text-muted-foreground absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2' />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder='Search for “biryani”'
          aria-label='Search Swiggy'
          maxLength={60}
          className='bg-card focus-visible:ring-primary/30 h-12 w-full rounded-2xl border pr-4 pl-10 text-[15px] shadow-xs outline-none focus-visible:ring-4'
        />
      </form>

      {a.at_risk && (
        <Link href='/app/attendance#save' className='border-warning/40 bg-warning/10 flex items-start gap-3 rounded-2xl border p-3.5'>
          <AlertTriangle className='text-warning mt-0.5 size-5 shrink-0' />
          <span className='flex-1 text-sm'>
            <b>Your streak needs saving.</b> Order from a new restaurant by {deadline(a.at_risk.deadline)} (
            {relative(a.at_risk.deadline, a.now).replace('in ', '')} left) to keep it.
          </span>
          <ArrowRight className='mt-0.5 size-4' />
        </Link>
      )}

      <section aria-label='Swiggy services' className='grid grid-cols-2 gap-2.5'>
        <Tile href='/app/order' title='Food' sub='₹149+ orders build your streak' icon={UtensilsCrossed} big tint='bg-[#fff1e8] text-primary' />
        <Tile href='/app/instamart' title='Instamart' sub='Groceries in minutes' icon={ShoppingBasket} tint='bg-[#f3eefe] text-[#7c3aed]' />
        <Tile href='/app/dineout' title='Dineout' sub='Use your badge cash' icon={Soup} tint='bg-[#eaf4ff] text-[#1d4ed8]' />
        <Link
          href='/app/campus'
          className='bg-primary promo-rings relative col-span-2 flex items-center gap-3 overflow-hidden rounded-3xl p-3.5 text-white shadow-sm transition-transform active:scale-[0.99]'
        >
          <span className='grid size-11 shrink-0 place-items-center rounded-2xl bg-white/15'>
            <ShieldCheck className='size-6' />
          </span>
          <span className='min-w-0 flex-1'>
            <span className='flex items-center gap-1.5 text-[16px] font-extrabold tracking-tight'>
              Campus <span className='text-primary rounded-md bg-white px-1.5 py-px text-[10px] font-extrabold'>NEW</span>
            </span>
            <span className='block text-[12px] text-white/85'>Mess Shield, Attendance streaks and badge rewards</span>
          </span>
          <ArrowRight className='size-5' />
        </Link>
      </section>

      <section aria-labelledby='for-campus'>
        <SectionTitle action={<Link href='/app/campus' className='text-primary text-sm font-semibold'>Open Campus</Link>}>
          <span id='for-campus' className='flex items-center gap-2'>
            Made for your hostel <NewTag />
          </span>
        </SectionTitle>
        <div className='no-scrollbar snap-row -mx-4 flex gap-3 overflow-x-auto px-4 pb-1'>
          <StreakBanner a={a} />
          <ShieldBanner flagged={flagged} booked={booked} />
          <BadgeBanner a={a} />
        </div>
      </section>

      <section aria-labelledby='mind'>
        <SectionTitle>
          <span id='mind'>What&apos;s on your mind?</span>
        </SectionTitle>
        <div className='grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5'>
          {MIND.map(m => (
            <Link key={m.label} href={`/app/order?q=${encodeURIComponent(m.q)}`} className='group flex flex-col items-center gap-1.5'>
              <span className={cn('grid size-16 place-items-center rounded-full transition-transform group-active:scale-95', m.tint)}>
                <m.icon className='size-7' strokeWidth={1.8} />
              </span>
              <span className='text-[12.5px] font-semibold'>{m.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className='bg-muted/60 rounded-2xl p-4'>
        <p className='text-[13px] font-bold'>How Campus works</p>
        <ol className='text-muted-foreground mt-2 space-y-1.5 text-[12.5px]'>
          <li>
            <b className='text-foreground'>1.</b> Two ₹149+ Swiggy orders a week mark you present. Miss one? Save it with a Backlog.
          </li>
          <li>
            <b className='text-foreground'>2.</b> Streaks earn Bronze, Silver and Gold, with Instamart and Dineout rewards.
          </li>
          <li>
            <b className='text-foreground'>3.</b> Mess Shield spots mess meals you'd skip and swaps them for ₹99–149 gate drops.
          </li>
        </ol>
      </section>
    </div>
  )
}

function Tile({
  href,
  title,
  sub,
  icon: Icon,
  tint,
  big
}: {
  href: string
  title: string
  sub: string
  icon: LucideIcon
  tint: string
  big?: boolean
}) {
  return (
    <Link
      href={href}
      className={cn(
        'bg-card relative flex flex-col justify-between overflow-hidden rounded-3xl border p-3.5 shadow-xs transition-transform active:scale-[0.98]',
        big ? 'row-span-2 min-h-[188px]' : 'min-h-[88px]'
      )}
    >
      <span>
        <span className='flex items-center gap-1.5'>
          <span className='text-[16px] font-extrabold tracking-tight'>{title}</span>
        </span>
        <span className='text-muted-foreground mt-0.5 block text-[11.5px] leading-snug'>{sub}</span>
      </span>
      <span className={cn('grid place-items-center self-end rounded-2xl', big ? 'size-20' : 'size-10', tint)}>
        <Icon className={big ? 'size-10' : 'size-5'} strokeWidth={1.8} />
      </span>
    </Link>
  )
}
