'use client'

import { useState } from 'react'

import { useRouter } from 'next/navigation'

import { ChevronRight, Loader2, Play } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { useTour } from '@/components/app/tour'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, setStudentId } from '@/lib/api'
import { CHAPTERS } from '@/lib/tour'
import { useAction, useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

const FACE: Record<string, string> = { riya: 'medal-bronze', dev: 'tiffin', ananya: 'flame', rohan: 'medal-gold', kavya: 'bag' }

export default function StartPage() {
  const router = useRouter()
  const tour = useTour()
  const personas = useApi<any[]>('/personas')
  const options = useApi<any>('/options')
  const [name, setName] = useState('')
  const [hostel, setHostel] = useState('')
  const { busy, run } = useAction()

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
    <div className='space-y-7'>
      <section className='bg-primary promo-rings relative -mx-4 -mt-4 overflow-hidden rounded-b-[2rem] px-5 pt-7 pb-6 text-white'>
        <div className='relative z-10'>
          <p className='text-[14px] font-extrabold'>Swiggy Campus League</p>
          <h1 className='mt-2 max-w-[230px] text-[32px] leading-[1.02] font-extrabold tracking-tight'>Order regularly. Eat well. Win the League.</h1>
          <button
            type='button'
            disabled={tour.loading !== null}
            onClick={() => tour.start(CHAPTERS[0].key, true)}
            className='text-primary mt-5 inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-5 text-[15px] font-extrabold'
          >
            {tour.loading ? <Loader2 className='size-4 animate-spin' /> : <Play className='size-4 fill-current' />} Play the demo
          </button>
        </div>
        <Art name='trophy' size={176} eager className='glide absolute -right-5 bottom-2' />
      </section>

      <section>
        <h2 className='text-[17px] font-extrabold tracking-tight'>Or step in as a student</h2>
        <p className='text-muted-foreground mb-3 text-[13.5px]'>Orders and payments are simulated.</p>
        {personas.loading && !personas.data && <LoadingBlock rows={3} />}
        {personas.error && <ErrorBlock message={personas.error.message} onRetry={personas.reload} />}
        <ul className='tile divide-y'>
          {(personas.data ?? []).map(p => (
            <li key={p.id}>
              <button
                type='button'
                onClick={() => {
                  setStudentId(p.id)
                  router.push(p.onboarded ? '/app' : '/app/onboarding')
                }}
                className='flex w-full items-center gap-3 px-3 py-2.5 text-left'
              >
                <Art name={FACE[p.id] ?? 'bag'} size={48} />
                <span className='min-w-0 flex-1'>
                  <span className='block text-[15px] leading-tight font-extrabold'>{p.name}</span>
                  <span className='text-muted-foreground mt-0.5 block text-[12.5px] leading-snug'>{p.blurb}</span>
                </span>
                <ChevronRight className='text-muted-foreground size-5 shrink-0' />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <form
        className='tile space-y-3 p-4'
        onSubmit={e => {
          e.preventDefault()
          create()
        }}
      >
        <h2 className='text-[17px] font-extrabold tracking-tight'>Or join as yourself</h2>
        <label className='block'>
          <span className='text-sm font-bold'>Your name</span>
          <Input className='mt-1.5 h-11' value={name} onChange={e => setName(e.target.value)} placeholder='e.g. Priya Nair' autoComplete='name' required maxLength={60} />
        </label>
        <fieldset>
          <legend className='text-sm font-bold'>Where you live</legend>
          <div className='mt-1.5 grid grid-cols-2 gap-2'>
            {(options.data?.hostels ?? []).map((h: any) => (
              <button
                type='button'
                key={h.id}
                onClick={() => setHostel(h.id)}
                aria-pressed={hostel === h.id}
                className={cn('rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition-colors', hostel === h.id ? 'border-primary bg-accent text-accent-foreground' : 'hover:bg-muted')}
              >
                {h.name}
                <span className='text-muted-foreground block text-xs font-medium'>{h.gate}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <Button type='submit' variant='brand' size='lg' className='h-12 w-full rounded-2xl text-[15px] font-bold' disabled={!name.trim() || !hostel || !!busy}>
          {busy ? 'Creating' : 'Continue'}
        </Button>
      </form>
    </div>
  )
}
