'use client'

// The two bars that follow the student around: what is in the cart, and an order on its way.

import Link from 'next/link'

import { ChevronRight } from 'lucide-react'

import { Art, DishTile } from '@/components/app/art'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { dishArt } from '@/lib/art'
import { useCart } from '@/lib/cart'
import { rupees } from '@/lib/format'
import { STAGES, useTracking } from '@/lib/tracking'

export function CartBar({ path }: { path: string }) {
  const cart = useCart()
  if (!cart.count || !cart.restaurant || !(path === '/app' || path === '/app/order' || path.startsWith('/app/restaurant'))) return null
  return (
    <div className='bg-background relative z-20 shrink-0 px-3 pt-1 pb-2.5'>
      <Link href='/app/cart' data-tour='view-cart' className='bg-success rise-in flex items-center gap-3 rounded-2xl p-2 pr-3.5 text-white shadow-[0_10px_24px_-10px_#1ba672]'>
        <span className='flex -space-x-5'>
          {cart.lines.slice(0, 2).map(l => (
            <DishTile key={l.dish.id} name={dishArt(l.dish.id, l.dish.name)} size={42} className='rounded-xl' />
          ))}
        </span>
        <span className='min-w-0 flex-1'>
          <span className='tabular block text-[14px] leading-tight font-extrabold'>
            {cart.count} item{cart.count > 1 ? 's' : ''}, {rupees(cart.total)}
          </span>
          <span className='block truncate text-xs text-white/85'>{cart.restaurant.name}</span>
        </span>
        <span className='flex items-center text-[14px] font-extrabold'>
          View cart <ChevronRight className='size-4' strokeWidth={3} />
        </span>
      </Link>
    </div>
  )
}

export function OrderBar({ path }: { path: string }) {
  const t = useTracking()
  if (!t.order || !['/app', '/app/order', '/app/league'].includes(path)) return null
  const there = t.progress >= 1
  return (
    <div className='bg-background relative z-20 shrink-0 px-3 pt-1 pb-2.5'>
      <Link href='/app/track' className='tile rise-in flex items-center gap-3 p-2 pr-3.5'>
        <Art name='bag' size={40} />
        <span className='min-w-0 flex-1'>
          <span className='block text-[14px] leading-tight font-extrabold'>{STAGES[t.stage].title}</span>
          <span className='text-muted-foreground block truncate text-xs'>{t.order.restaurant}</span>
        </span>
        <span className='bg-primary tabular rounded-xl px-2.5 py-1.5 text-[13px] font-extrabold text-white'>{there ? 'Delivered' : `${t.minutesLeft} min`}</span>
      </Link>
    </div>
  )
}

/** A cart holds one restaurant, as on Swiggy. */
export function CartClash() {
  const cart = useCart()
  return (
    <Dialog open={!!cart.clash} onOpenChange={o => !o && cart.settleClash(false)}>
      {cart.clash && (
        <DialogContent className='max-w-sm' showCloseButton={false}>
          <DialogHeader>
            <DialogTitle className='text-lg font-extrabold'>Replace your cart?</DialogTitle>
            <DialogDescription>
              Adding {cart.clash.name} from {cart.clash.restaurantName} clears the dishes from {cart.restaurant?.name}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className='flex-row'>
            <Button variant='outline' className='h-11 flex-1 rounded-xl' onClick={() => cart.settleClash(false)}>
              Keep it
            </Button>
            <Button variant='brand' className='h-11 flex-1 rounded-xl' onClick={() => cart.settleClash(true)}>
              Replace
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
