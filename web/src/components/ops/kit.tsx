'use client'

import type { ReactNode } from 'react'

import { Check, X } from 'lucide-react'

import { cn } from '@/lib/utils'

export function PageHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className='mb-6 flex flex-wrap items-end justify-between gap-3'>
      <div>
        <h1 className='text-2xl font-extrabold tracking-tight'>{title}</h1>
        {sub && <p className='text-muted-foreground mt-1 max-w-2xl text-sm'>{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function Card({ title, sub, children, className, action }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn('bg-card rounded-2xl border p-5', className)}>
      {(title || action) && (
        <div className='mb-4 flex items-start justify-between gap-3'>
          <div>
            {title && <h2 className='text-[15px] font-bold'>{title}</h2>}
            {sub && <p className='text-muted-foreground mt-0.5 text-xs'>{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className='bg-card rounded-2xl border p-4'>
      <p className='text-muted-foreground text-xs font-semibold'>{label}</p>
      <p className='tabular mt-1 text-2xl font-extrabold tracking-tight'>{value}</p>
      {hint && <p className={cn('mt-0.5 text-xs', tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-destructive' : 'text-muted-foreground')}>{hint}</p>}
    </div>
  )
}

export function Pill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', ok ? 'bg-success/15 text-success' : 'bg-destructive/10 text-destructive')}>
      {ok ? <Check className='size-3' strokeWidth={3} /> : <X className='size-3' strokeWidth={3} />} {children}
    </span>
  )
}

export function SimNote({ children }: { children?: ReactNode }) {
  return (
    <p className='bg-muted text-muted-foreground rounded-xl px-3 py-2 text-xs'>
      <b className='text-foreground'>Simulated data.</b> {children ?? 'Numbers come from a documented simulation, not real Swiggy data. Use them to check the method, not to decide.'}
    </p>
  )
}

/** Format a pilot metric value or target by its unit. */
export function fmtMetric(v: number, unit: string) {
  if (unit === '₹') return `₹${v.toFixed(2)}`
  if (unit === 'share') return `${Math.round(v * 100)}%`
  if (unit === 'of 5') return `${v.toFixed(2)} / 5`
  return `${v} ${unit}`
}
