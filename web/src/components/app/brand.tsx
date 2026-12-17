import { Trophy } from 'lucide-react'

import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('bg-primary text-primary-foreground grid size-8 place-items-center rounded-[10px]', className)}>
      <Trophy className='size-[17px]' strokeWidth={2.4} />
    </span>
  )
}

export function Brand({ sub = true, onBrand }: { sub?: boolean; onBrand?: boolean }) {
  return (
    <span className='flex items-center gap-2.5'>
      <BrandMark className={onBrand ? 'text-primary bg-white' : undefined} />
      <span className='leading-tight'>
        <span className='block text-[15px] font-extrabold tracking-tight whitespace-nowrap'>Swiggy Campus League</span>
        {sub && <span className='text-muted-foreground block text-[11px] font-medium'>Attendance and Tiffin</span>}
      </span>
    </span>
  )
}
