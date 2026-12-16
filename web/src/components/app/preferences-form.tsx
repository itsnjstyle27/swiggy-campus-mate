'use client'

import { useState } from 'react'

import { Plus, X } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

export type Prefs = { veg: boolean; dislikes: string[]; cuisines: string[]; budget_max: number; max_meals_per_week: number }

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type='button'
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'rounded-full border px-3 py-1.5 text-[13px] font-semibold capitalize transition-colors',
        on ? 'border-primary bg-accent text-accent-foreground' : 'bg-card hover:bg-muted'
      )}
    >
      {children}
    </button>
  )
}

export function PreferencesForm({ value, onChange, options }: { value: Prefs; onChange: (p: Prefs) => void; options: { dislikes: string[]; cuisines: string[] } }) {
  const [custom, setCustom] = useState('')
  const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x])
  const extra = value.dislikes.filter(d => !options.dislikes.includes(d))

  return (
    <div className='space-y-6'>
      <div className='bg-card flex items-center justify-between rounded-2xl border p-4'>
        <div>
          <p className='font-semibold'>Vegetarian only</p>
          <p className='text-muted-foreground text-xs'>We&apos;ll only suggest veg dishes.</p>
        </div>
        <Switch checked={value.veg} onCheckedChange={v => onChange({ ...value, veg: v })} aria-label='Vegetarian only' />
      </div>

      <div>
        <p className='font-semibold'>Mess dishes you skip</p>
        <p className='text-muted-foreground mb-2.5 text-xs'>Mess Shield flags any meal that has these. Spellings like ghiya or bottle gourd are matched too.</p>
        <div className='flex flex-wrap gap-2'>
          {[...options.dislikes, ...extra].map(d => (
            <Chip key={d} on={value.dislikes.includes(d)} onClick={() => onChange({ ...value, dislikes: toggle(value.dislikes, d) })}>
              {d}
            </Chip>
          ))}
        </div>
        <form
          className='mt-3 flex gap-2'
          onSubmit={e => {
            e.preventDefault()
            const v = custom.trim().toLowerCase()
            if (v && !value.dislikes.includes(v)) onChange({ ...value, dislikes: [...value.dislikes, v] })
            setCustom('')
          }}
        >
          <Input value={custom} onChange={e => setCustom(e.target.value)} placeholder='Add another, e.g. methi' maxLength={30} className='h-10' />
          <button type='submit' className='hover:bg-muted grid size-10 shrink-0 place-items-center rounded-lg border' aria-label='Add dislike'>
            <Plus className='size-4' />
          </button>
        </form>
        {value.dislikes.length > 0 && (
          <p className='text-muted-foreground mt-2 flex flex-wrap items-center gap-1 text-xs'>
            Skipping:
            {value.dislikes.map(d => (
              <button key={d} type='button' onClick={() => onChange({ ...value, dislikes: value.dislikes.filter(x => x !== d) })}
                className='bg-muted inline-flex items-center gap-1 rounded-full px-2 py-0.5 capitalize' aria-label={`Remove ${d}`}>
                {d} <X className='size-3' />
              </button>
            ))}
          </p>
        )}
      </div>

      <div>
        <p className='font-semibold'>Food you like</p>
        <p className='text-muted-foreground mb-2.5 text-xs'>Used to rank replacement dishes.</p>
        <div className='flex flex-wrap gap-2'>
          {options.cuisines.map(c => (
            <Chip key={c} on={value.cuisines.includes(c)} onClick={() => onChange({ ...value, cuisines: toggle(value.cuisines, c) })}>
              {c}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className='font-semibold'>Most you&apos;ll pay for a meal</p>
        <div className='mt-2.5 grid grid-cols-3 gap-2'>
          {[109, 129, 149].map(b => (
            <Chip key={b} on={value.budget_max === b} onClick={() => onChange({ ...value, budget_max: b })}>
              ₹{b}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className='font-semibold'>Meals to replace each week</p>
        <p className='text-muted-foreground mb-2.5 text-xs'>Most students escape 2–3 meals a week. Up to 3.</p>
        <div className='grid grid-cols-3 gap-2'>
          {[1, 2, 3].map(n => (
            <Chip key={n} on={value.max_meals_per_week === n} onClick={() => onChange({ ...value, max_meals_per_week: n })}>
              {n} meal{n > 1 ? 's' : ''}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  )
}
