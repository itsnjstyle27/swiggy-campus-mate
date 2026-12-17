'use client'

import { useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { ArrowLeft, Bell, ChevronDown, MapPin, SlidersHorizontal } from 'lucide-react'

import { Alerts, useAlerts } from '@/components/app/alerts'
import { cn } from '@/lib/utils'

/** The delivery address, notifications and profile, on the app's five main tabs. */
export function PlaceHeader({ me, brand, onDemo }: { me: any; brand: boolean; onDemo: () => void }) {
  const [open, setOpen] = useState(false)
  const alerts = useAlerts(Boolean(me))
  const round = cn('grid size-9 shrink-0 place-items-center rounded-full', brand ? 'bg-white/18 hover:bg-white/28' : 'bg-muted hover:bg-border')
  return (
    <header className={cn('relative z-20 flex items-center gap-2 px-4 pt-2 pb-2.5', brand ? 'bg-primary text-white' : 'bg-card shadow-[0_1px_0_var(--border)]')}>
      <Link href='/app/profile' className='min-w-0 flex-1' aria-label='Delivery address and profile'>
        <span className='flex items-center gap-1 text-[16px] leading-tight font-extrabold'>
          <MapPin className={cn('size-[18px] shrink-0', !brand && 'text-primary')} strokeWidth={2.4} />
          <span className='truncate'>{me?.hostel_name ?? ' '}</span>
          <ChevronDown className='size-4 shrink-0' />
        </span>
        <span className={cn('block truncate pl-[22px] text-xs', brand ? 'text-white/85' : 'text-muted-foreground')}>{me ? `Orders come to ${me.hostel_gate}` : ' '}</span>
      </Link>
      <button type='button' onClick={onDemo} aria-label='Open demo controls' className={cn(round, 'rails:hidden')}>
        <SlidersHorizontal className='size-[18px]' />
      </button>
      <button type='button' onClick={() => setOpen(true)} aria-label={`Notifications, ${alerts.length}`} data-tour='bell' className={cn(round, 'relative')}>
        <Bell className='size-[18px]' strokeWidth={2.2} />
        {alerts.length > 0 && (
          <span className={cn('tabular absolute -top-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full text-[10px] font-extrabold', brand ? 'text-primary bg-white' : 'bg-primary text-white')}>
            {alerts.length}
          </span>
        )}
      </button>
      <Link href='/app/profile' aria-label='Profile' className={cn('grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold', brand ? 'text-primary bg-white' : 'bg-primary text-white')}>
        {me?.name?.[0] ?? ''}
      </Link>
      <Alerts open={open} alerts={alerts} onClose={() => setOpen(false)} />
    </header>
  )
}

/** Every screen below the tabs: a way back and a title. */
export function BackHeader({ title, sub, fallback }: { title: string; sub?: string; fallback: string }) {
  const router = useRouter()
  return (
    <header className='bg-card relative z-20 flex items-center gap-2 px-2 py-2 shadow-[0_1px_0_var(--border)]'>
      <button
        type='button'
        aria-label='Back'
        onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
        className='hover:bg-muted grid size-10 shrink-0 place-items-center rounded-full'
      >
        <ArrowLeft className='size-5' strokeWidth={2.4} />
      </button>
      <span className='min-w-0 flex-1'>
        <h1 className='truncate text-[17px] leading-tight font-extrabold tracking-tight'>{title}</h1>
        {sub && <span className='text-muted-foreground block truncate text-xs'>{sub}</span>}
      </span>
    </header>
  )
}
