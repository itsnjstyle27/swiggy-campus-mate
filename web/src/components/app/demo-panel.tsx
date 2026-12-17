'use client'

// Everything around the phone that a real student would never see: the campus clock, who you are, and Swiggy's MCP servers at work.

import { useEffect, useState } from 'react'

import { FastForward, Moon, RotateCcw, Sun } from 'lucide-react'
import { toast } from 'sonner'

import { api, getStudentId, invalidate, setStudentId } from '@/lib/api'
import { dayTime } from '@/lib/format'
import { useAction, useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

type Persona = { id: string; name: string; hostel_name: string; blurb: string; onboarded: boolean }

const JUMPS = [
  { key: 'tonight', label: 'After 9 pm', icon: Moon, done: 'It is just past tonight’s cut-off' },
  { key: 'tomorrow', label: 'Tomorrow', icon: Sun, done: 'It is tomorrow, 6 pm' },
  { key: 'next_monday', label: 'Next week', icon: FastForward, done: 'A new week has started' }
]

export function CampusClock() {
  const clock = useApi<{ now: string }>('/clock')
  const { busy, run } = useAction()
  const go = (key: string, path: string, msg: string) =>
    run(key, async () => {
      try {
        await api(path, { method: 'POST' })
        if (key === 'reset') window.dispatchEvent(new Event('league:reset'))
        invalidate()
        toast.success(msg)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  return (
    <section>
      <div className='flex items-center justify-between'>
        <h2 className='text-muted-foreground text-[13px] font-bold'>Campus clock</h2>
        <button
          type='button'
          disabled={!!busy}
          onClick={() => go('reset', '/demo/reset', 'Back to Tuesday, 6 pm')}
          className='text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs font-semibold'
        >
          <RotateCcw className={cn('size-3.5', busy === 'reset' && 'animate-spin')} /> Reset
        </button>
      </div>
      <p className='tabular mt-0.5 text-[22px] font-extrabold tracking-tight' aria-live='polite'>
        {clock.data ? dayTime(clock.data.now) : ' '}
      </p>
      <div className='mt-2 grid grid-cols-3 gap-1.5'>
        {JUMPS.map(j => (
          <button
            key={j.key}
            type='button'
            disabled={!!busy}
            onClick={() => go(j.key, `/clock/jump?to=${j.key}`, j.done)}
            className='bg-card hover:border-primary/50 flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[12px] font-bold disabled:opacity-60'
          >
            <j.icon className='text-primary size-4' /> {j.label}
          </button>
        ))}
      </div>
    </section>
  )
}

export function Students({ onPick }: { onPick?: () => void }) {
  const personas = useApi<Persona[]>('/personas')
  const [sid, setSid] = useState<string | null>(null)
  useEffect(() => {
    const read = () => setSid(getStudentId())
    read()
    window.addEventListener('league:student', read)
    return () => window.removeEventListener('league:student', read)
  }, [])
  return (
    <section>
      <h2 className='text-muted-foreground text-[13px] font-bold'>See it as</h2>
      <ul className='mt-1.5 space-y-0.5'>
        {(personas.data ?? []).map(p => {
          const on = sid === p.id
          return (
            <li key={p.id}>
              <button
                type='button'
                aria-pressed={on}
                onClick={() => {
                  setStudentId(p.id)
                  onPick?.()
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-2xl p-1.5 pr-2 text-left transition-colors',
                  on ? 'bg-card shadow-[0_8px_24px_-14px_#02060c33]' : 'hover:bg-foreground/5'
                )}
              >
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-extrabold', on ? 'bg-primary text-white' : 'bg-foreground/8')}>{p.name[0]}</span>
                <span className='min-w-0'>
                  <span className='block text-[13px] leading-tight font-bold'>{p.name}</span>
                  <span className='text-muted-foreground line-clamp-2 block text-[11.5px] leading-tight'>{p.blurb}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ------------------------------------------------------------------ Swiggy MCP, live */

type Call = { id: number; server: string; tool: string; args: Record<string, any>; ok: boolean; ms: number }

/** What a tool call did, in plain words. */
function say(c: Call) {
  const q = c.args.query
  const map: Record<string, string> = {
    search_restaurants: `Found restaurants for “${q}”`,
    search_menu: q ? `Found dishes for “${q}”` : 'Read a menu',
    get_restaurant_menu: 'Read a restaurant’s menu',
    update_food_cart: 'Built the cart',
    get_food_cart: 'Got the bill',
    flush_food_cart: 'Emptied the cart',
    fetch_food_coupons: 'Checked Swiggy coupons',
    search_products: q ? `Found products for “${q}”` : 'Read the Instamart shelf',
    search_restaurants_dineout: 'Found tables near campus'
  }
  return map[c.tool] ?? c.tool
}

export function McpFeed({ limit = 8 }: { limit?: number }) {
  const log = useApi<Call[]>(`/ops/mcp-log?limit=${limit}`)
  const reload = log.reload
  useEffect(() => {
    const t = setInterval(() => !document.hidden && reload(), 2000)
    return () => clearInterval(t)
  }, [reload])
  const calls = log.data ?? []
  return (
    <section className='min-h-0 overflow-hidden [mask-image:linear-gradient(#000_calc(100%-1.5rem),#0000)]'>
      <h2 className='text-muted-foreground flex items-center gap-2 pl-0.5 text-[13px] font-bold'>
        <span className='relative flex size-2'>
          <span className='bg-success absolute inset-0 animate-ping rounded-full opacity-60' />
          <span className='bg-success relative size-2 rounded-full' />
        </span>
        Swiggy MCP calls, as they happen
      </h2>
      {calls.length === 0 ? (
        <p className='text-muted-foreground mt-2 pb-7 text-xs'>Open Food and the calls appear here.</p>
      ) : (
        <ul className='mt-2 space-y-2 pb-6'>
          {calls.map(c => (
            <li key={c.id} className='feed-in flex items-baseline gap-2'>
              <span className='min-w-0 flex-1'>
                <span className='block truncate text-[12.5px] leading-tight font-semibold'>{say(c)}</span>
                <span className='text-muted-foreground block truncate font-mono text-[10.5px]'>
                  {c.server}.{c.tool}
                </span>
              </span>
              <span className={cn('tabular text-[11px] font-semibold', c.ok ? 'text-muted-foreground' : 'text-destructive')}>{c.ok ? `${c.ms} ms` : 'failed'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
