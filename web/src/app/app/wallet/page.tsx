'use client'

import { useState } from 'react'

import { ArrowDownLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { Art, DishTile } from '@/components/app/art'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, invalidate } from '@/lib/api'
import { dishArt } from '@/lib/art'
import { dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function WalletPage() {
  const w = useApi<any>('/wallet')
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState<number | null>(null)

  const topup = async (amount: number) => {
    if (!Number.isFinite(amount) || amount < 1 || amount > 6000) return toast.error('Add between ₹1 and ₹6,000.')
    setBusy(amount)
    try {
      await api('/wallet/topup', { method: 'POST', json: { amount } })
      toast.success(`Added ${rupees(amount)} (simulated payment)`)
      setCustom('')
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  if (w.loading && !w.data) return <LoadingBlock rows={3} />
  if (w.error) return <ErrorBlock message={w.error.message} onRetry={w.reload} />
  const d = w.data

  return (
    <div className='space-y-6'>
      <section className='promo-rings relative overflow-hidden rounded-[1.5rem] bg-[#1e1f24] p-5 text-white'>
        <div className='relative z-10'>
          <p className='text-[13px] font-bold text-white/80'>Available to book</p>
          <p className='tabular mt-1 text-[44px] leading-none font-extrabold tracking-[-0.03em]'>{rupees(d.available_rs)}</p>
          <dl className='mt-5 flex gap-8 text-sm'>
            <div>
              <dt className='text-[12px] text-white/75'>Balance</dt>
              <dd className='tabular font-bold'>{rupees(d.balance_rs)}</dd>
            </div>
            <div>
              <dt className='text-[12px] text-white/75'>Held for booked meals</dt>
              <dd className='tabular font-bold'>{rupees(d.held_rs)}</dd>
            </div>
          </dl>
        </div>
        <Art name='tiffin' size={132} eager className='absolute top-1 -right-3' />
      </section>
      <p className='text-muted-foreground -mt-2 text-[13.5px] leading-snug'>Each meal is paid from here at 9 pm the night before. Skip it before that and it costs nothing.</p>
      {d.kept_by_skipping_rs > 0 && (
        <p className='bg-success/10 text-success rounded-2xl px-3.5 py-2.5 text-sm font-bold'>
          {rupees(d.kept_by_skipping_rs)} kept by skipping meals in time
        </p>
      )}

      <section>
        <SectionTitle>Add money</SectionTitle>
        <div className='grid grid-cols-3 gap-2'>
          {[300, 500, 1000].map(v => (
            <Button key={v} variant='outline' className='h-12 rounded-2xl text-[15px] font-bold' disabled={busy !== null} onClick={() => topup(v)}>
              {busy === v ? <Loader2 className='animate-spin' /> : `+${rupees(v)}`}
            </Button>
          ))}
        </div>
        <form
          className='mt-2 flex gap-2'
          onSubmit={e => {
            e.preventDefault()
            topup(Number(custom))
          }}
        >
          <Input type='number' inputMode='numeric' min={1} max={6000} placeholder='Other amount' value={custom} onChange={e => setCustom(e.target.value)} className='h-12 rounded-2xl' aria-label='Other amount in rupees' />
          <Button type='submit' variant='brand' className='h-12 rounded-2xl px-6 font-bold' disabled={busy !== null || !custom}>
            Add
          </Button>
        </form>
        <p className='text-muted-foreground mt-2 text-xs'>Prototype: top-ups are simulated. No real payment is taken.</p>
      </section>

      <section className='pb-2'>
        <SectionTitle>History</SectionTitle>
        {d.ledger.length === 0 ? (
          <p className='text-muted-foreground text-sm'>Nothing yet.</p>
        ) : (
          <ul className='tile divide-y'>
            {d.ledger.map((t: any, i: number) => (
              <li key={i} className='flex items-center gap-3 px-3.5 py-2.5'>
                {t.amount_rs > 0 ? (
                  <span className='bg-success/15 text-success grid size-12 shrink-0 place-items-center rounded-2xl'>
                    <ArrowDownLeft className='size-5' />
                  </span>
                ) : (
                  <DishTile name={dishArt('', t.label)} size={48} className='rounded-2xl' />
                )}
                <span className='min-w-0 flex-1'>
                  <span className='block truncate text-[14px] font-bold'>{t.label}</span>
                  <span className='text-muted-foreground block text-[12px]'>{dayTime(t.at)}</span>
                </span>
                <span className={cn('tabular text-sm font-bold', t.amount_rs > 0 && 'text-success')}>{rupees(t.amount_rs, { sign: true })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
