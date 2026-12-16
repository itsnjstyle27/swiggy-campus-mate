'use client'

import { useState } from 'react'

import { useRouter } from 'next/navigation'

import { ArrowRight, UserPlus } from 'lucide-react'
import { toast } from 'sonner'

import { Brand } from '@/components/app/brand'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, setStudentId } from '@/lib/api'
import { useAction, useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function StartPage() {
  const router = useRouter()
  const personas = useApi<any[]>('/personas')
  const options = useApi<any>('/options')
  const [name, setName] = useState('')
  const [hostel, setHostel] = useState('')
  const { busy, run } = useAction()

  const pick = (id: string, onboarded: boolean) => {
    setStudentId(id)
    router.push(onboarded ? '/app' : '/app/onboarding')
  }

  const create = () =>
    run('create', async () => {
      try {
        const s = await api('/students', { method: 'POST', json: { name, hostel_id: hostel } })
        setStudentId(s.id)
        router.push('/app/onboarding')
      } catch (e) {
        toast.error((e as Error).message)
      }
    })

  return (
    <div className='pt-6'>
      <Brand />
      <h1 className='mt-8 text-2xl font-extrabold tracking-tight text-balance'>Skip the worst mess meals. Keep the streak.</h1>
      <p className='text-muted-foreground mt-2 text-sm'>
        Pick a student to try the prototype, or join as yourself. Payments and orders are simulated.
      </p>

      <h2 className='mt-7 mb-2.5 text-sm font-bold'>Try as a student</h2>
      {personas.loading && <LoadingBlock rows={3} />}
      {personas.error && <ErrorBlock message={personas.error.message} onRetry={personas.reload} />}
      <ul className='space-y-2'>
        {(personas.data ?? []).map(p => (
          <li key={p.id}>
            <button
              type='button'
              onClick={() => pick(p.id, p.onboarded)}
              className='bg-card hover:border-primary/50 group flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors'
            >
              <span className='bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold'>
                {p.name.split(' ').map((x: string) => x[0]).join('')}
              </span>
              <span className='min-w-0 flex-1'>
                <span className='block font-semibold'>
                  {p.name} <span className='text-muted-foreground text-xs font-medium'>· {p.hostel_name}</span>
                </span>
                <span className='text-muted-foreground block text-xs'>{p.blurb}</span>
              </span>
              <ArrowRight className='text-muted-foreground group-hover:text-primary size-4' />
            </button>
          </li>
        ))}
      </ul>

      <h2 className='mt-8 mb-2.5 text-sm font-bold'>Or join as yourself</h2>
      <form
        className='bg-card space-y-3 rounded-2xl border p-4'
        onSubmit={e => {
          e.preventDefault()
          create()
        }}
      >
        <label className='block'>
          <span className='text-sm font-semibold'>Your name</span>
          <Input className='mt-1.5 h-11' value={name} onChange={e => setName(e.target.value)} placeholder='e.g. Priya Nair' autoComplete='name' required maxLength={60} />
        </label>
        <fieldset>
          <legend className='text-sm font-semibold'>Your hostel</legend>
          <div className='mt-1.5 grid grid-cols-2 gap-2'>
            {(options.data?.hostels ?? []).map((h: any) => (
              <button
                type='button'
                key={h.id}
                onClick={() => setHostel(h.id)}
                aria-pressed={hostel === h.id}
                className={cn('rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors',
                  hostel === h.id ? 'border-primary bg-accent text-accent-foreground' : 'hover:bg-muted')}
              >
                {h.name}
                <span className='text-muted-foreground block text-xs font-medium'>{h.gate}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <Button type='submit' variant='brand' size='lg' className='h-11 w-full' disabled={!name.trim() || !hostel || !!busy}>
          <UserPlus /> {busy ? 'Creating…' : 'Continue'}
        </Button>
      </form>
    </div>
  )
}
