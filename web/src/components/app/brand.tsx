import { ShieldCheck } from 'lucide-react'

import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('bg-primary text-primary-foreground grid size-8 place-items-center rounded-[10px]', className)}>
      <ShieldCheck className='size-[18px]' strokeWidth={2.4} />
    </span>
  )
}

export function Brand({ sub = true }: { sub?: boolean }) {
  return (
    <span className='flex items-center gap-2.5'>
      <BrandMark />
      <span className='leading-tight'>
        <span className='block text-[15px] font-extrabold tracking-tight'>Mess Shield</span>
        {sub && <span className='text-muted-foreground block text-[11px] font-medium'>+ Swiggy Attendance</span>}
      </span>
    </span>
  )
}
