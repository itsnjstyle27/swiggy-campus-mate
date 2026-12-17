'use client'

import Link from 'next/link'

import { Copy } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { RewardMoment } from '@/components/app/league-bits'
import { Empty, ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { rewardArt } from '@/lib/art'
import { rupees, shortDate } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const STUB: Record<string, string> = {
  food: 'bg-primary',
  food_free: 'bg-primary',
  instamart: 'bg-[#6d28d9]',
  dineout: 'bg-[#1d4ed8]',
  gift: 'bg-[#9a6b00]'
}
const USE_AT: Record<string, { href: string; label: string }> = {
  food: { href: '/app/order', label: 'Order' },
  food_free: { href: '/app/order', label: 'Order' },
  instamart: { href: '/app/instamart', label: 'Shop' },
  dineout: { href: '/app/dineout', label: 'Book' }
}

export default function RewardsPage() {
  const league = useApi<any>('/league')
  if (league.loading && !league.data) return <LoadingBlock rows={4} />
  if (league.error) return <ErrorBlock message={league.error.message} onRetry={league.reload} />
  const a = league.data
  if (!a?.enrolled) return null
  const ready = a.rewards.filter((r: any) => !r.used)
  const used = a.rewards.filter((r: any) => r.used)
  const worth = ready.reduce((s: number, r: any) => s + r.value_rs, 0)

  if (a.rewards.length === 0)
    return (
      <Empty
        art='gift'
        title='Your first reward is two weeks away'
        action={
          <Button variant='brand' className='h-11 rounded-xl px-6' render={<Link href='/app/order' />}>
            Order now
          </Button>
        }
      >
        Place {a.target} orders this week and {a.target} next week to earn {rupees(a.coupon_ladder[0].value_rs)}.
      </Empty>
    )

  return (
    <div className='space-y-6'>
      <RewardMoment rewards={a.rewards} />
      <section className='bg-primary promo-rings relative flex items-center overflow-hidden rounded-[1.5rem] px-5 py-3 text-white' data-tour='rewards-total'>
        <div className='relative z-10 flex-1'>
          <p className='text-[13px] font-bold text-white/85'>Ready to use</p>
          <p className='tabular text-[42px] leading-tight font-extrabold tracking-tight'>{rupees(worth)}</p>
          <p className='text-[13px] text-white/90'>{rupees(a.rewards_total_rs)} earned in the League so far</p>
        </div>
        <Art name='gift' size={118} eager className='relative z-10 -mr-2' />
      </section>

      <section>
        <SectionTitle>{ready.length} to spend</SectionTitle>
        {ready.length === 0 && <p className='text-muted-foreground text-sm'>You have used everything. Your next order earns more.</p>}
        <ul className='space-y-3'>
          {ready.map((r: any) => (
            <li key={r.id} className='drop-shadow-[0_6px_12px_rgb(2_6_12/0.08)]'>
              <div className='ticket bg-card flex overflow-hidden rounded-2xl' style={{ '--stub': '92px' } as React.CSSProperties}>
                <div className={cn('flex w-[92px] shrink-0 flex-col items-center justify-center text-white', STUB[r.channel])}>
                  <span className='tabular text-[24px] font-extrabold tracking-tight'>{rupees(r.value_rs)}</span>
                  <span className='text-[10.5px] font-bold text-white/85'>{r.channel === 'gift' ? 'GIFT CARD' : r.channel === 'food_free' ? 'FREE ORDER' : 'OFF'}</span>
                </div>
                <div className='flex min-w-0 flex-1 items-center gap-2 border-l-2 border-dashed p-3'>
                  <div className='min-w-0 flex-1'>
                    <p className='text-[14.5px] leading-snug font-extrabold'>{r.label}</p>
                    <p className='text-muted-foreground text-xs'>
                      {r.title}, {shortDate(r.granted_at)}
                    </p>
                    <div className='mt-2 flex items-center gap-3'>
                      <button
                        type='button'
                        onClick={() => navigator.clipboard?.writeText(r.code).then(() => toast.success('Code copied'))}
                        className='bg-muted flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[11.5px] font-semibold'
                        aria-label={`Copy code ${r.code}`}
                      >
                        {r.code} <Copy className='size-3' />
                      </button>
                      {USE_AT[r.channel] && (
                        <Link href={USE_AT[r.channel].href} className='text-primary text-[12.5px] font-extrabold'>
                          {USE_AT[r.channel].label}
                        </Link>
                      )}
                    </div>
                  </div>
                  <Art name={rewardArt(r)} size={54} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {used.length > 0 && (
        <section>
          <SectionTitle>Used</SectionTitle>
          <ul className='tile divide-y'>
            {used.map((r: any) => (
              <li key={r.id} className='text-muted-foreground flex items-center gap-3 px-3.5 py-2 text-[13px]'>
                <Art name={rewardArt(r)} size={30} className='opacity-50 grayscale' />
                <span className='flex-1'>{r.title}</span>
                <span className='tabular font-semibold'>{rupees(r.value_rs)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
