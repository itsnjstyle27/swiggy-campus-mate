'use client'

import { useEffect, useState } from 'react'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead, Pill, Stat } from '@/components/ops/kit'
import { useApi } from '@/lib/use-api'

const DEFAULTS = { margin_pct: 7.7, order_rs: 250, meal_rs: 130, cofund_pct: 50 }
type Inputs = typeof DEFAULTS

const FIELDS: { key: keyof Inputs; label: string; min: number; max: number; step: number; fmt: (v: number) => string }[] = [
  { key: 'margin_pct', label: 'Contribution margin', min: 2, max: 20, step: 0.1, fmt: v => `${v.toFixed(1)}%` },
  { key: 'order_rs', label: 'Typical order', min: 149, max: 600, step: 1, fmt: v => `₹${v}` },
  { key: 'meal_rs', label: 'Mess Shield meal', min: 99, max: 149, step: 1, fmt: v => `₹${v}` },
  { key: 'cofund_pct', label: 'Dineout restaurant co-funding', min: 0, max: 100, step: 5, fmt: v => `${v}%` }
]

export default function EconomicsPage() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS)
  const [q, setQ] = useState(new URLSearchParams(DEFAULTS as any).toString())
  useEffect(() => {
    const t = setTimeout(() => setQ(new URLSearchParams(Object.fromEntries(Object.entries(inp).map(([k, v]) => [k, String(v)]))).toString()), 200)
    return () => clearTimeout(t)
  }, [inp])
  const e = useApi<any>(`/ops/economics?${q}`)
  const d = e.data

  return (
    <>
      <PageHead title='Unit economics' sub='Does each badge bonus pay for itself? Move the inputs to stress-test the business model.' />
      <div className='grid gap-5 lg:grid-cols-[320px_1fr]'>
        <Card title='Inputs' action={<button type='button' className='text-primary text-xs font-semibold' onClick={() => setInp(DEFAULTS)}>Reset</button>}>
          <div className='space-y-5'>
            {FIELDS.map(f => (
              <label key={f.key} className='block'>
                <span className='flex justify-between text-sm'>
                  <span className='font-semibold'>{f.label}</span>
                  <span className='tabular font-bold'>{f.fmt(inp[f.key])}</span>
                </span>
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
        <div className='space-y-5'>
          {e.error ? (
            <ErrorBlock message={e.error.message} onRetry={e.reload} />
          ) : !d ? (
            <LoadingBlock rows={3} />
          ) : (
            <>
              <div className='grid grid-cols-2 gap-3'>
                <Stat label='Margin per regular order' value={`₹${d.margin_per_order_rs.toFixed(2)}`} />
                <Stat label='Margin per Mess Shield meal' value={`₹${d.margin_per_meal_rs.toFixed(2)}`} />
              </div>
              <Card title='Break-even per badge' sub='Extra orders Swiggy needs from a student to cover that badge’s bonus.'>
                <table className='w-full text-sm'>
                  <thead>
                    <tr className='text-muted-foreground border-b text-xs'>
                      <th className='py-2 text-left'>Badge</th>
                      <th className='py-2 text-right'>Swiggy cost</th>
                      <th className='py-2 text-right'>If regular orders</th>
                      <th className='py-2 text-right'>If Mess Shield meals</th>
                      <th className='py-2 text-right'>Clears if half of ~6 are new?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.badges.map((b: any) => (
                      <tr key={b.badge} className='border-b last:border-0'>
                        <td className='py-2.5 font-semibold'>{b.badge}</td>
                        <td className='tabular py-2.5 text-right'>₹{b.swiggy_cost_rs}</td>
                        <td className='tabular py-2.5 text-right'>{b.extra_orders_needed_order}</td>
                        <td className='tabular py-2.5 text-right'>{b.extra_orders_needed_meal}</td>
                        <td className='py-2.5 text-right'>
                          <Pill ok={b.clears_if_half_new}>{b.clears_if_half_new ? 'yes' : 'no'}</Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className='text-muted-foreground mt-3 text-xs'>
                  A student holding a streak for 4 weeks places up to 6 extra orders (2/week minus their usual). If only half are truly new, a badge clears when it needs 3
                  or fewer. Instamart credit is Swiggy-funded; Dineout credit is co-funded by restaurants.
                </p>
              </Card>
              <Card title='Guardrail'>
                <p className='text-sm'>{d.stop_rule}</p>
              </Card>
            </>
          )}
        </div>
      </div>
    </>
  )
}
