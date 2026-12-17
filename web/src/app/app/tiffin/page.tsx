'use client'

import Link from 'next/link'

import { ChevronRight, Wallet } from 'lucide-react'

import { Art } from '@/components/app/art'
import { FullTiffin } from '@/components/app/full-tiffin'
import { BadgeIcon, RewardMoment } from '@/components/app/league-bits'
import { MealLeave } from '@/components/app/meal-leave'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { BookedMeals } from '@/components/app/tiffin-bits'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'

export default function TiffinPage() {
  const me = useApi<any>('/me')
  const tiffin = useApi<any>('/tiffin')
  const league = useApi<any>('/league')
  const wallet = useApi<any>('/wallet')
  if (me.error) return <ErrorBlock message={me.error.message} onRetry={me.reload} />
  if (!me.data) return <LoadingBlock rows={4} />
  const hostel = me.data.living === 'hostel'
  const badge = league.data?.badge

  return (
    <div className='space-y-6'>
      <RewardMoment rewards={league.data?.rewards} />
      <section className='bg-primary promo-rings relative -mx-4 -mt-4 overflow-hidden rounded-b-[1.75rem] px-4 pt-3 pb-4 text-white'>
        <div className='relative z-10 flex items-center'>
          <div className='min-w-0 flex-1'>
            <h2 className='text-[28px] leading-tight font-extrabold tracking-tight'>{hostel ? 'Meal Leave' : 'Full Tiffin'}</h2>
            <p className='mt-1 text-[14px] leading-snug text-white/90'>{hostel ? 'Keep the mess. Replace only its bad meals.' : 'Every meal of your week from one partner, at one clear price.'}</p>
          </div>
          <Art name='tiffin' size={122} eager className='-my-2 -mr-2' />
        </div>
        <div className='relative z-10 mt-2 flex gap-2'>
          <Link href='/app/wallet' className='flex flex-1 items-center gap-2 rounded-2xl bg-white/16 px-3 py-2 hover:bg-white/24' aria-label='Tiffin wallet'>
            <Wallet className='size-5' />
            <span className='flex-1 leading-tight'>
              <b className='tabular block text-[15px]'>{wallet.data ? rupees(wallet.data.available_rs) : ' '}</b>
              <span className='text-[11.5px] text-white/85'>in your wallet</span>
            </span>
            <ChevronRight className='size-4' />
          </Link>
          {badge && (
            <span className='flex flex-1 items-center gap-2 rounded-2xl bg-white/16 px-3 py-2'>
              <BadgeIcon badge={badge.key} size='sm' />
              <span className='leading-tight'>
                <b className='block text-[15px]'>{badge.tiffin_pct}% off</b>
                <span className='text-[11.5px] text-white/85'>with {badge.name}</span>
              </span>
            </span>
          )}
        </div>
      </section>
      {tiffin.error ? <ErrorBlock message={tiffin.error.message} onRetry={tiffin.reload} /> : <BookedMeals data={tiffin.data} />}
      {hostel ? <MealLeave /> : <FullTiffin hasPlan={Boolean(tiffin.data?.plans.length)} />}
    </div>
  )
}
