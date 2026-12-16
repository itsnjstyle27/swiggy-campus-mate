'use client'

import { useEffect } from 'react'

import { CalendarClock, FastForward, Moon, RotateCcw, Sun, Users } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { api, invalidate, setStudentId } from '@/lib/api'
import { dayTime } from '@/lib/format'
import { useAction, useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

type Persona = { id: string; name: string; hostel_name: string; blurb: string; onboarded: boolean }

/** Prototype-only controls: the campus clock and who you are. Never part of the real app. */
export function DemoPanel({ studentId, compact = false }: { studentId: string | null; compact?: boolean }) {
  const clock = useApi<{ now: string; week_start: string }>('/clock')
  const personas = useApi<Persona[]>('/personas')
  const { busy, run } = useAction()
  const reloadClock = clock.reload

  useEffect(() => {
    const t = setInterval(reloadClock, 30000)
    return () => clearInterval(t)
  }, [reloadClock])

  const move = (key: string, fn: () => Promise<unknown>, msg: string) =>
    run(key, async () => {
      try {
        await fn()
        invalidate()
        toast.success(msg)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })

  return (
    <div className={cn('bg-card rounded-2xl border p-4 text-sm', compact && 'border-0 p-0')}>
      <div className='flex items-center gap-2'>
        <CalendarClock className='text-primary size-4' />
        <p className='text-muted-foreground text-xs font-semibold'>Campus clock (simulated)</p>
      </div>
      <p className='tabular mt-1 text-lg font-bold' aria-live='polite'>
        {clock.data ? dayTime(clock.data.now) : '…'}
      </p>
      <div className='mt-3 grid grid-cols-2 gap-2'>
        <Button size='sm' variant='outline' disabled={!!busy}
          onClick={() => move('3h', () => api('/clock/advance', { method: 'POST', json: { hours: 3 } }), 'Moved 3 hours ahead')}>
          <FastForward /> +3 hours
        </Button>
        <Button size='sm' variant='outline' disabled={!!busy}
          onClick={() => move('tonight', () => api('/clock/jump?to=tonight', { method: 'POST' }), 'Jumped to 8:30 pm')}>
          <Moon /> 8:30 pm
        </Button>
        <Button size='sm' variant='outline' disabled={!!busy}
          onClick={() => move('tomorrow', () => api('/clock/jump?to=tomorrow_morning', { method: 'POST' }), 'Jumped to tomorrow 9 am')}>
          <Sun /> Tomorrow
        </Button>
        <Button size='sm' variant='brand' disabled={!!busy}
          onClick={() => move('monday', () => api('/clock/jump?to=next_monday', { method: 'POST' }), 'New week started')}>
          <FastForward /> Next week
        </Button>
      </div>
      <p className='text-muted-foreground mt-2 text-xs'>Cut-offs, deliveries and streaks follow this clock. It only moves forward.</p>

      <div className='mt-4 flex items-center gap-2'>
        <Users className='text-primary size-4' />
        <p className='text-muted-foreground text-xs font-semibold'>Switch student</p>
      </div>
      <ul className='mt-2 space-y-1.5'>
        {(personas.data ?? []).map(p => (
          <li key={p.id}>
            <button
              type='button'
              onClick={() => {
                setStudentId(p.id)
                toast(`Now viewing as ${p.name.split(' ')[0]}`)
              }}
              className={cn(
                'hover:bg-muted w-full rounded-xl border px-3 py-2 text-left transition-colors',
                studentId === p.id ? 'border-primary bg-accent' : 'border-transparent'
              )}
              aria-pressed={studentId === p.id}
            >
              <span className='block text-[13px] font-semibold'>
                {p.name} <span className='text-muted-foreground font-normal'>· {p.hostel_name}</span>
              </span>
              <span className='text-muted-foreground block text-xs'>{p.blurb}</span>
            </button>
          </li>
        ))}
      </ul>
      <Button
        size='sm'
        variant='ghost'
        className='text-muted-foreground mt-3 w-full'
        disabled={!!busy}
        onClick={() => {
          if (!window.confirm('Reset all demo data and the clock? Everything you did in the demo is cleared.')) return
          move('reset', () => api('/demo/reset', { method: 'POST' }), 'Demo reset')
        }}
      >
        <RotateCcw /> Reset demo
      </Button>
    </div>
  )
}
