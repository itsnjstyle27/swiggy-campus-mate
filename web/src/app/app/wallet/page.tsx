'use client'

import { useState } from 'react'

import { ArrowDownLeft, ArrowUpRight, Loader2, PiggyBank } from 'lucide-react'
import { toast } from 'sonner'

import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, invalidate } from '@/lib/api'
import { dayTime, rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function WalletPage() {
  const w = useApi<any>('/wallet')
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState<number | null>(null)

  const topup = async (amount: number) => {
    if (!Number.isFinite(amount) || amount < 50 || amount > 2000) return toast.error('Add between ₹50 and ₹2,000.')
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
      <div>
        <h1 className='text-xl font-extrabold tracking-tight'>Mess Shield wallet</h1>
        <p className='text-muted-foreground text-sm'>Meals are paid from here at each cut-off. Skipped meals are never charged.</p>
      </div>
      <section className='bg-foreground text-background rounded-3xl p-5'>
        <p className='text-xs font-semibold opacity-70'>Available to book</p>
        <p className='tabular mt-1 text-4xl font-extrabold tracking-tight'>{rupees(d.available_rs)}</p>
        <div className='mt-4 grid grid-cols-2 gap-3 text-sm'>
          <div>
            <p className='text-xs opacity-70'>Balance</p>
            <p className='tabular font-bold'>{rupees(d.balance_rs)}</p>
          </div>
          <div>
            <p className='text-xs opacity-70'>Held for booked meals</p>
            <p className='tabular font-bold'>{rupees(d.reserved_rs)}</p>
          </div>
        </div>
      </section>
      {d.saved_by_skipping_rs > 0 && (
        <p className='bg-success/10 text-success flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-semibold'>
          <PiggyBank className='size-4' /> {rupees(d.saved_by_skipping_rs)} kept by skipping meals before cut-off
        </p>
      )}

      <section>
        <SectionTitle>Add money</SectionTitle>
        <div className='grid grid-cols-3 gap-2'>
          {[149, 300, 500].map(v => (
            <Button key={v} variant='outline' className='h-11' disabled={busy !== null} onClick={() => topup(v)}>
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
          <Input type='number' inputMode='numeric' min={50} max={2000} placeholder='Other amount' value={custom} onChange={e => setCustom(e.target.value)} className='h-11' aria-label='Other amount in rupees' />
          <Button type='submit' className='h-11' disabled={busy !== null || !custom}>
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
          <ul className='bg-card divide-y rounded-2xl border'>
            {d.ledger.map((t: any, i: number) => (
              <li key={i} className='flex items-center gap-3 px-3.5 py-2.5'>
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', t.amount_rs > 0 ? 'bg-success/15 text-success' : 'bg-muted')}>
                  {t.amount_rs > 0 ? <ArrowDownLeft className='size-4' /> : <ArrowUpRight className='size-4' />}
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='block truncate text-[13px] font-semibold'>{t.label}</span>
                  <span className='text-muted-foreground block text-[11px]'>{dayTime(t.at)}</span>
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
