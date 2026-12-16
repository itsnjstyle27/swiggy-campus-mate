'use client'

import type { ReactNode } from 'react'

import { AlertTriangle, RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export function LoadingBlock({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-busy='true' aria-label='Loading'>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className='h-20 w-full rounded-2xl' />
      ))}
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role='alert' className='border-destructive/30 bg-destructive/5 flex items-start gap-3 rounded-2xl border p-4'>
      <AlertTriangle className='text-destructive mt-0.5 size-5 shrink-0' />
      <div className='flex-1 text-sm'>
        <p className='font-semibold'>Couldn&apos;t load this</p>
        <p className='text-muted-foreground mt-0.5'>{message}</p>
      </div>
      {onRetry && (
        <Button size='sm' variant='outline' onClick={onRetry}>
          <RefreshCw /> Retry
        </Button>
      )}
    </div>
  )
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className='bg-card flex flex-col items-center rounded-2xl border border-dashed px-6 py-8 text-center'>
      {icon && <div className='bg-muted text-muted-foreground mb-3 grid size-11 place-items-center rounded-full'>{icon}</div>}
      <p className='font-semibold'>{title}</p>
      {children && <div className='text-muted-foreground mt-1 max-w-xs text-sm'>{children}</div>}
      {action && <div className='mt-4'>{action}</div>}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className='mb-2.5 flex items-end justify-between gap-3'>
      <h2 className='text-[15px] font-bold tracking-tight'>{children}</h2>
      {action}
    </div>
  )
}
