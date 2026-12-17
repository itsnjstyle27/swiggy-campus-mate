'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { RotateCw } from 'lucide-react'

import { DishTile } from '@/components/app/art'
import { Empty, ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { dishArt } from '@/lib/art'
import { useCart } from '@/lib/cart'
import { dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'

export default function OrdersPage() {
  const past = useApi<any[]>('/orders')
  const cart = useCart()
  const router = useRouter()
  if (past.error) return <ErrorBlock message={past.error.message} onRetry={past.reload} />
  if (!past.data) return <LoadingBlock rows={4} />
  if (!past.data.length)
    return (
      <Empty
        art='bag'
        title='No orders yet'
        action={
          <Button variant='brand' className='h-11 rounded-xl px-6' render={<Link href='/app/order' />}>
            Order now
          </Button>
        }
      >
        Two a week start your streak.
      </Empty>
    )
  return (
    <ul className='space-y-3'>
      {past.data.map(o => {
        const again = o.items.every((i: any) => i.id && i.price)
        return (
          <li key={o.id} className='tile p-3.5'>
            <div className='flex items-start gap-3'>
              <DishTile name={dishArt(o.items[0]?.id, o.items[0]?.name)} size={64} />
              <div className='min-w-0 flex-1'>
                <Link href={`/app/restaurant/${o.restaurant_id}`} className='block truncate text-[15px] font-extrabold'>
                  {o.restaurant_name}
                </Link>
                <p className='text-muted-foreground text-[13px] leading-snug'>{o.items.map((i: any) => `${i.quantity} x ${i.name}`).join(', ')}</p>
                <p className='text-muted-foreground mt-0.5 text-xs'>
                  {dayTime(o.placed_at)}
                  {o.purpose === 'backlog' && <b className='text-primary'> Revived a week</b>}
                </p>
              </div>
            </div>
            <div className='mt-3 flex items-center justify-between border-t pt-2.5'>
              <span className='text-[13px]'>
                <b className='tabular'>{rupees(o.paid_rs ?? o.amount_rs)}</b>
                {o.coupon_rs > 0 && <span className='text-success font-semibold'> {rupees(o.coupon_rs)} saved</span>}
              </span>
              {again && (
                <button
                  type='button'
                  onClick={() => {
                    cart.fill(
                      o.items.map((i: any) => ({
                        qty: i.quantity,
                        dish: { id: i.id, name: i.name, price: i.price / i.quantity, isVeg: Boolean(i.veg), restaurantId: o.restaurant_id, restaurantName: o.restaurant_name }
                      }))
                    )
                    router.push('/app/cart')
                  }}
                  className='text-primary flex items-center gap-1.5 text-[13px] font-extrabold'
                >
                  <RotateCw className='size-3.5' strokeWidth={2.8} /> Reorder
                </button>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
