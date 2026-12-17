'use client'

// The bell. Nothing here is scripted: every line is worked out from the student's own League, Tiffin and mess menu.

import Link from 'next/link'

import { Art } from '@/components/app/art'
import { nextOrderWins } from '@/components/app/league-bits'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { deadline, dayTime, parse, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'

type Alert = { key: string; art: string; title: string; body: string; href: string }

export function useAlerts(signedIn: boolean): Alert[] {
  const league = useApi<any>(signedIn ? '/league' : null)
  const me = useApi<any>(signedIn ? '/me' : null)
  const week = useApi<any>(me.data?.living === 'hostel' ? '/tiffin/leave/week?which=this' : null)
  const a = league.data
  if (!a?.enrolled) return []
  const out: Alert[] = []
  const wins = nextOrderWins(a)
  if (a.at_risk)
    out.push({ key: 'risk', art: 'flame', title: `Your ${a.at_risk.streak}-week streak is on hold`, body: `Revive last week by ${deadline(a.at_risk.deadline)}.`, href: '/app/attendance#save' })
  if (wins.length > 0)
    out.push({ key: 'wins', art: 'gift', title: `One order away from ${wins.length} reward${wins.length > 1 ? 's' : ''}`, body: wins.map(w => w.title).join(', '), href: '/app/order' })
  else if (a.run.days > 1 && !a.run.ordered_today)
    out.push({ key: 'run', art: 'trophy', title: `Keep your ${a.run.days}-day Run`, body: `Order before midnight. ${a.run.days_to_next} more to ${a.run.next_bonus.label}.`, href: '/app/order' })
  const soon = tomorrow(week.data)
  if (soon?.bad)
    out.push({ key: 'mess', art: 'tiffin', title: `${soon.bad.dishes[0]} for ${soon.bad.meal} tomorrow`, body: `Take leave by ${dayTime(soon.bad.cutoff)}.`, href: '/app/tiffin' })
  const fresh = a.rewards.filter((r: any) => !r.used)
  if (fresh.length > 0)
    out.push({ key: 'rewards', art: 'bag', title: `${fresh.length} reward${fresh.length > 1 ? 's' : ''} ready to use`, body: `Worth ${rupees(fresh.reduce((s: number, r: any) => s + r.value_rs, 0))} in all.`, href: '/app/rewards' })
  return out
}

/** Tomorrow's mess meals, and the first one this student would probably skip. */
export function tomorrow(week: any) {
  if (week?.menu_status !== 'ready') return null
  const next = parse(week.now)
  next.setDate(next.getDate() + 1)
  const day = week.days.find((d: any) => parse(d.date).toDateString() === next.toDateString())
  if (!day) return null
  const meals = day.meals.filter((m: any) => m.can_leave)
  return { day, meals, bad: meals.find((m: any) => m.likely_skip && m.open && !m.booked) ?? null }
}

export function Alerts({ open, alerts, onClose }: { open: boolean; alerts: Alert[]; onClose: () => void }) {
  return (
    <Sheet open={open} onOpenChange={o => !o && onClose()}>
      <SheetContent side='bottom' className='text-foreground'>
        <SheetHeader className='pb-0'>
          <SheetTitle className='text-lg font-extrabold'>For you today</SheetTitle>
          <SheetDescription className={alerts.length ? 'sr-only' : ''}>{alerts.length ? 'Your notifications' : 'You’re all caught up.'}</SheetDescription>
        </SheetHeader>
        <ul className='space-y-1 px-2 pb-5'>
          {alerts.map(x => (
            <li key={x.key}>
              <Link href={x.href} onClick={onClose} className='hover:bg-muted flex items-center gap-3 rounded-2xl px-2 py-2'>
                <Art name={x.art} size={48} />
                <span className='min-w-0 flex-1'>
                  <span className='block text-sm font-bold'>{x.title}</span>
                  <span className='text-muted-foreground block text-[13px]'>{x.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  )
}
