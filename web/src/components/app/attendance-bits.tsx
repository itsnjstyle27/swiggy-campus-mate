'use client'

import { useEffect, useState } from 'react'

import { Award, Check, PartyPopper } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, invalidate } from '@/lib/api'
import { cn } from '@/lib/utils'

export const BADGE_STYLE: Record<string, { ring: string; bg: string; text: string; label: string }> = {
  bronze: { ring: 'ring-[#c98b55]', bg: 'bg-[#f6e6d8] dark:bg-[#3a2716]', text: 'text-[#8a5527] dark:text-[#e0a87a]', label: 'Bronze' },
  silver: { ring: 'ring-[#9aa3ad]', bg: 'bg-[#eceff2] dark:bg-[#2a2e33]', text: 'text-[#56606b] dark:text-[#c3cbd4]', label: 'Silver' },
  gold: { ring: 'ring-[#e0b23a]', bg: 'bg-[#fbf0cf] dark:bg-[#3a2f10]', text: 'text-[#8a6a10] dark:text-[#f2cf62]', label: 'Gold' }
}

export function BadgeIcon({ badge, size = 'md', dim = false }: { badge: string; size?: 'sm' | 'md' | 'lg'; dim?: boolean }) {
  const s = BADGE_STYLE[badge]
  const dims = { sm: 'size-7 [&_svg]:size-3.5', md: 'size-10 [&_svg]:size-5', lg: 'size-16 [&_svg]:size-8' }[size]
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full ring-2', dims, s.bg, s.text, s.ring, dim && 'opacity-35 grayscale')}>
      <Award strokeWidth={2.2} />
    </span>
  )
}

/** Two slots for the weekly target, filled as orders count. */
export function WeekDots({ orders, target }: { orders: number; target: number }) {
  return (
    <div className='flex items-center gap-1.5' role='img' aria-label={`${Math.min(orders, target)} of ${target} orders this week`}>
      {Array.from({ length: target }).map((_, i) => (
        <span
          key={i}
          className={cn(
            'grid size-8 place-items-center rounded-full border-2 transition-colors',
            i < orders ? 'border-success bg-success text-success-foreground' : 'border-dashed border-border'
          )}
        >
          {i < orders && <Check className='size-4' strokeWidth={3} />}
        </span>
      ))}
      {orders > target && <span className='text-success text-xs font-bold'>+{orders - target}</span>}
    </div>
  )
}

/** The badge moment: shown once when a new badge's bonus is issued. */
export function BadgeCelebration({ rewards }: { rewards: { badge: string; label: string; code: string; seen: boolean }[] | undefined }) {
  const fresh = (rewards ?? []).filter(r => !r.seen)
  const [open, setOpen] = useState(false)
  const latest = fresh[fresh.length - 1]

  useEffect(() => {
    if (latest) setOpen(true)
  }, [latest])

  if (!latest) return null
  const perk = { bronze: 5, silver: 10, gold: 15 }[latest.badge as 'bronze'] ?? 0
  const close = async () => {
    setOpen(false)
    try {
      await api('/attendance/rewards/seen', { method: 'POST' })
    } finally {
      invalidate()
    }
  }
  return (
    <Dialog open={open} onOpenChange={o => (o ? setOpen(true) : close())}>
      <DialogContent className='text-center'>
        <div className='mx-auto'>
          <BadgeIcon badge={latest.badge} size='lg' />
        </div>
        <DialogHeader className='items-center'>
          <p className='text-primary flex items-center gap-1.5 text-xs font-bold'>
            <PartyPopper className='size-4' /> New badge
          </p>
          <DialogTitle className='text-2xl font-extrabold'>{BADGE_STYLE[latest.badge].label} unlocked</DialogTitle>
          <DialogDescription className='text-base'>
            Mess Shield meals are now <b className='text-foreground'>{perk}% cheaper</b> for as long as you hold {BADGE_STYLE[latest.badge].label}.
          </DialogDescription>
        </DialogHeader>
        <div className='bg-muted rounded-xl p-3 text-sm'>
          <p className='font-semibold'>{latest.label}</p>
          <p className='text-muted-foreground mt-0.5'>
            Code <span className='tabular text-foreground font-mono font-bold'>{latest.code}</span>
          </p>
        </div>
        <Button variant='brand' size='lg' className='h-11 w-full' onClick={close}>
          Nice
        </Button>
      </DialogContent>
    </Dialog>
  )
}
