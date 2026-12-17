'use client'

import { useEffect, useState } from 'react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead, Pill, Stat } from '@/components/ops/kit'
import { rupees } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const DEFAULTS = { margin_pct: 7.7, order_rs: 225, redemption_pct: 70, cofund_pct: 0, baseline_per_week: 0.5 }
type Inputs = typeof DEFAULTS

const FIELDS: { key: keyof Inputs; label: string; hint: string; min: number; max: number; step: number; fmt: (v: number) => string }[] = [
  { key: 'margin_pct', label: 'Contribution margin', hint: 'What Swiggy keeps of each order', min: 2, max: 20, step: 0.1, fmt: v => `${v.toFixed(1)}%` },
  { key: 'order_rs', label: 'Typical order', hint: 'Average delivery order: ₹220 to ₹230', min: 100, max: 500, step: 5, fmt: v => `₹${v}` },
  { key: 'redemption_pct', label: 'Rewards actually used', hint: 'The rest expire', min: 0, max: 100, step: 5, fmt: v => `${v}%` },
  { key: 'cofund_pct', label: 'Paid by restaurants and brands', hint: 'Starts at zero: the plan should not need it', min: 0, max: 100, step: 5, fmt: v => `${v}%` },
  { key: 'baseline_per_week', label: 'Orders a week without the League', hint: 'Only orders above this are extra', min: 0, max: 2, step: 0.1, fmt: v => v.toFixed(1) }
]

const query = (i: Inputs) => new URLSearchParams(Object.entries(i).map(([k, v]) => [k, String(v)])).toString()
const signed = (n: number) => rupees(n, { sign: true })

export default function EconomicsPage() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS)
  const [q, setQ] = useState(query(DEFAULTS))
  useEffect(() => {
    const t = setTimeout(() => setQ(query(inp)), 200)
    return () => clearTimeout(t)
  }, [inp])
  const e = useApi<any>(`/ops/economics?${q}`)
  const d = e.data

  return (
    <>
      <PageHead title='Economics' sub='Do the rewards pay for themselves? Every input is an assumption. Move them to see where the plan breaks.' />
      <div className='grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]'>
        <Card
          title='Assumptions'
          action={
            <button type='button' className='text-primary text-xs font-semibold' onClick={() => setInp(DEFAULTS)}>
              Reset
            </button>
          }
        >
          <div className='space-y-5'>
            {FIELDS.map(f => (
              <label key={f.key} className='block'>
                <span className='flex justify-between gap-3 text-sm'>
                  <span className='font-semibold'>{f.label}</span>
                  <span className='tabular font-bold'>{f.fmt(inp[f.key])}</span>
                </span>
                <span className='text-muted-foreground block text-xs'>{f.hint}</span>
                <input
                  type='range'
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={inp[f.key]}
                  onChange={ev => setInp({ ...inp, [f.key]: Number(ev.target.value) })}
                  className='accent-primary mt-2 w-full'
                />
              </label>
            ))}
          </div>
        </Card>
        {e.error ? (
          <ErrorBlock message={e.error.message} onRetry={e.reload} />
        ) : !d ? (
          <LoadingBlock rows={3} />
        ) : (
          <div className='space-y-5'>
            <div className='grid grid-cols-2 gap-3'>
              <Stat label='Swiggy earns per extra order' value={`₹${d.margin_per_order_rs.toFixed(2)}`} hint='Typical order times margin' />
              <Stat label='Swiggy pays per ₹100 of rewards' value={`₹${d.swiggy_share_pct}`} hint='The rest expire unused' />
            </div>
            <Card title='Three kinds of student' sub='What one student earns in rewards, and what their extra orders bring in.'>
              <div className='overflow-x-auto'>
                <table className='w-full min-w-[560px] text-sm'>
                  <thead>
                    <tr className='text-muted-foreground border-b text-xs'>
                      <th className='py-2 text-left font-semibold'>Student</th>
                      <th className='py-2 text-right font-semibold'>Extra orders</th>
                      <th className='py-2 text-right font-semibold'>Rewards earned</th>
                      <th className='py-2 text-right font-semibold'>Swiggy pays</th>
                      <th className='py-2 text-right font-semibold'>Swiggy earns</th>
                      <th className='py-2 text-right font-semibold'>Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.patterns.map((p: any) => (
                      <tr key={p.key} className='border-b align-top last:border-0'>
                        <td className='py-3 pr-3'>
                          <b>{p.name.split(': ')[0]}</b>
                          <span className='text-muted-foreground block text-xs'>{p.name.split(': ')[1]}</span>
                        </td>
                        <td className='tabular py-3 text-right'>{p.extra_orders}</td>
                        <td className='py-3 text-right'>
                          <span className='tabular'>{rupees(p.face_rs)}</span>
                          <span className='text-muted-foreground block text-[11px]'>
                            {p.parts
                              .filter((x: any) => x.rs > 0)
                              .map((x: any) => `${x.part.split(' ')[0] === 'Daily' ? 'Run' : x.part.split(' ')[0]} ${rupees(x.rs)}`)
                              .join(', ')}
                          </span>
                        </td>
                        <td className='tabular py-3 text-right'>{rupees(p.cost_rs)}</td>
                        <td className='tabular py-3 text-right'>{rupees(p.contribution_rs)}</td>
                        <td className={cn('tabular py-3 pl-3 text-right font-extrabold whitespace-nowrap', p.net_rs < 0 ? 'text-destructive' : 'text-success')}>{signed(p.net_rs)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className='bg-destructive/5 border-destructive/20 mt-4 rounded-xl border p-3.5 text-sm'>
                <p className='font-semibold'>The risk: if students used every reward they earned, the net per student would be:</p>
                <p className='text-muted-foreground mt-1'>
                  {d.patterns.map((p: any) => `${p.name.split(': ')[0]} ${signed(p.full_cost_net_rs)}`).join(', ')}. All three break even as long as Swiggy pays for {Math.min(...d.patterns.map((p: any) => p.breakeven_share_pct))}% or less of what students earn.
                </p>
              </div>
            </Card>
            <Card title='Badge discounts on Tiffin' sub={`Each badge on a ₹${d.tiffin_meal_rs} meal. The discount should stay below what Swiggy earns on it.`}>
              <table className='w-full text-sm'>
                <thead>
                  <tr className='text-muted-foreground border-b text-xs'>
                    <th className='py-2 text-left font-semibold'>Badge</th>
                    <th className='py-2 text-right font-semibold'>Discount</th>
                    <th className='py-2 text-right font-semibold'>Swiggy earns</th>
                    <th className='py-2 text-right font-semibold'>Covered?</th>
                  </tr>
                </thead>
                <tbody>
                  {d.tiffin.map((t: any) => (
                    <tr key={t.badge} className='border-b last:border-0'>
                      <td className='py-2.5 font-semibold'>
                        {t.badge} <span className='text-muted-foreground font-normal'>{t.pct}% off</span>
                      </td>
                      <td className='tabular py-2.5 text-right'>₹{t.discount_rs.toFixed(1)}</td>
                      <td className='tabular py-2.5 text-right'>₹{t.contribution_rs.toFixed(1)}</td>
                      <td className='py-2.5 text-right'>
                        <Pill ok={t.discount_rs <= t.contribution_rs}>{t.discount_rs <= t.contribution_rs ? 'yes' : 'no'}</Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title='Stop rule'>
              <p className='text-sm'>{d.stop_rule}</p>
            </Card>
          </div>
        )}
      </div>
    </>
  )
}
