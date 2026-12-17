'use client'

// The phone the student app lives in. On a laptop it is a device on a stage; on a real phone it is simply the screen.

import { createContext, useContext, useState, type ReactNode } from 'react'

import { createPortal } from 'react-dom'

import { BatteryFull, Signal, Wifi } from 'lucide-react'

import { parse } from '@/lib/format'
import { cn } from '@/lib/utils'

type Phone = { screen: HTMLElement | null; dock: HTMLElement | null }
const Ctx = createContext<Phone>({ screen: null, dock: null })
export const usePhone = () => useContext(Ctx)

/** A press on the demo controls beside the phone must not close what is open inside it. */
export function onlyInsidePhone(screen: HTMLElement | null, open: boolean, d: { reason: string; event: Event; cancel: () => void }) {
  if (open || !screen || (d.reason !== 'outside-press' && d.reason !== 'focus-out')) return true
  const target = d.event.target as Node | null
  if (target && screen.contains(target)) return true
  d.cancel()
  return false
}

/** How much an element is drawn larger or smaller than it is laid out: on-screen distances divided by this are its own pixels. */
export const scaleOf = (el: HTMLElement) => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1

/** Puts a bar between the page and the tab bar: the cart, a booking button, an order on its way. */
export function Dock({ children }: { children: ReactNode }) {
  const { dock } = usePhone()
  return dock ? createPortal(<div className='px-3 pt-2 pb-2.5'>{children}</div>, dock) : null
}

export function PhoneFrame({ now, tone, children }: { now?: string; tone: 'brand' | 'plain'; children: (dockRef: (el: HTMLElement | null) => void) => ReactNode }) {
  const [screen, setScreen] = useState<HTMLElement | null>(null)
  const [dock, setDock] = useState<HTMLElement | null>(null)
  const at = now ? parse(now) : null
  return (
    <div className='phone-box h-dvh w-full shrink-0'>
      <div className='phone-body h-full w-full frame:rounded-[56px] frame:bg-[#15161a] frame:p-[10px] frame:shadow-[0_40px_80px_-30px_#02060c73,0_0_0_1px_#2b2d33]'>
        <div ref={setScreen} className='phone-screen bg-background relative flex h-full w-full flex-col overflow-hidden frame:rounded-[46px]'>
          <div aria-hidden className={cn('relative hidden h-10 shrink-0 items-center justify-between px-7 text-[13px] font-bold frame:flex', tone === 'brand' ? 'bg-primary text-white' : 'bg-card')}>
            <span className='tabular'>{at ? `${at.getHours() % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')}` : ''}</span>
            <span className='absolute top-2.5 left-1/2 h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-black' />
            <span className='flex items-center gap-1.5'>
              <Signal className='size-3.5' strokeWidth={2.6} /> <Wifi className='size-3.5' strokeWidth={2.6} /> <BatteryFull className='size-[18px]' />
            </span>
          </div>
          <Ctx.Provider value={{ screen, dock }}>{children(setDock)}</Ctx.Provider>
        </div>
      </div>
    </div>
  )
}
