'use client'

import type { ReactNode } from 'react'

import { AlertTriangle, RefreshCw } from 'lucide-react'

import { Art } from '@/components/app/art'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export function LoadingBlock({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-busy='true' aria-label='Loading'>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className='h-24 w-full rounded-[1.25rem]' />
      ))}
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role='alert' className='border-destructive/30 bg-destructive/5 flex items-start gap-3 rounded-2xl border p-4'>
      <AlertTriangle className='text-destructive mt-0.5 size-5 shrink-0' />
      <div className='flex-1 text-sm'>
        <p className='font-semibold'>Couldn’t load this</p>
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

export function Empty({ art, title, children, action }: { art?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className='flex flex-col items-center px-6 py-10 text-center'>
      {art && <Art name={art} size={132} className='mb-3' />}
      <p className='text-[17px] font-extrabold'>{title}</p>
      {children && <div className='text-muted-foreground mt-1 max-w-xs text-sm'>{children}</div>}
      {action && <div className='mt-5'>{action}</div>}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className='mb-3 flex items-end justify-between gap-3'>
      <h2 className='text-[17px] leading-tight font-extrabold tracking-tight'>{children}</h2>
      {action && <span className='shrink-0'>{action}</span>}
    </div>
  )
}
