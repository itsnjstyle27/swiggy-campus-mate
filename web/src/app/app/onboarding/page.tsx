'use client'

import { useEffect, useState } from 'react'

import { useRouter } from 'next/navigation'

import { BadgeCheck, Mail } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { PreferencesForm, type Prefs } from '@/components/app/preferences-form'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, setStudentId } from '@/lib/api'
import { useAction, useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function Onboarding() {
  const router = useRouter()
  const me = useApi<any>('/me')
  const options = useApi<any>('/options')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [demoCode, setDemoCode] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<Prefs>({ veg: false, dislikes: [], cuisines: [], budget_max: 149 })
  const { busy, run } = useAction()

  useEffect(() => {
    if (me.data) {
      setPrefs({ veg: me.data.veg, dislikes: me.data.dislikes, cuisines: me.data.cuisines, budget_max: me.data.budget_max })
      if (me.data.onboarded) router.replace('/app/league')
    }
  }, [me.data, router])

  if (me.loading && !me.data) return <LoadingBlock className='pt-10' />
  if (me.error) return <ErrorBlock message={me.error.message} onRetry={me.reload} />
  const verified = me.data?.verified

  const send = () =>
    run('send', async () => {
      try {
        const r = await api('/me/verify/start', { method: 'POST', json: { email } })
        setDemoCode(r.demo_code)
        toast.success(`Code sent to ${r.sent_to}`)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  const confirm = () =>
    run('confirm', async () => {
      try {
        await api('/me/verify/confirm', { method: 'POST', json: { code } })
        toast.success('Verified with Student Rewards')
        me.reload()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  const finish = () =>
    run('finish', async () => {
      try {
        await api('/me/preferences', { method: 'PATCH', json: { ...prefs, finish_onboarding: true } })
        toast.success("You're in. Your first week has started.")
        // Full navigation so the app shell reloads the profile instead of bouncing back on stale "not onboarded" data.
        window.location.assign('/app/league')
      } catch (e) {
        toast.error((e as Error).message)
      }
    })

  return (
    <div>
      <section className='bg-primary promo-rings relative -mx-4 -mt-4 overflow-hidden rounded-b-[2rem] px-5 pt-5 pb-6 text-white'>
        <button
          type='button'
          className='relative z-10 text-[13px] font-bold text-white/90 underline-offset-2 hover:underline'
          onClick={() => {
            setStudentId(null)
            router.replace('/app/start')
          }}
        >
          Not {me.data?.name?.split(' ')[0] ?? 'you'}? Switch
        </button>
        <div className='relative z-10 mt-9 max-w-[220px]'>
          <div className='flex gap-1.5' role='img' aria-label={`Step ${verified ? 2 : 1} of 2`}>
            <span className='h-1.5 w-9 rounded-full bg-white' />
            <span className={cn('h-1.5 w-9 rounded-full', verified ? 'bg-white' : 'bg-white/35')} />
          </div>
          <h1 className='mt-3 text-[30px] leading-[1.04] font-extrabold tracking-tight'>{verified ? 'What do you like to eat?' : 'Verify you’re a student'}</h1>
        </div>
        <Art name={verified ? 'thali' : 'trophy'} size={172} eager className='absolute -right-6 bottom-1' />
      </section>

      {!verified ? (
        <div className='mt-5 space-y-4'>
          <p className='text-muted-foreground text-[14.5px] leading-snug'>
            The League is for students verified with Swiggy Student Rewards. Use your college email.
          </p>
          <form className='tile space-y-3 p-4' onSubmit={e => { e.preventDefault(); send() }}>
            <label className='block'>
              <span className='text-sm font-semibold'>College email</span>
              <Input type='email' inputMode='email' autoComplete='email' className='mt-1.5 h-11' placeholder='you@college.ac.in'
                value={email} onChange={e => setEmail(e.target.value)} required />
            </label>
            <Button type='submit' variant={demoCode ? 'outline' : 'brand'} className='h-12 w-full rounded-2xl text-[15px] font-bold' disabled={!email || !!busy}>
              <Mail /> {demoCode ? 'Send a new code' : 'Send code'}
            </Button>
          </form>
          {demoCode && (
            <form className='tile rise-in space-y-3 p-4' onSubmit={e => { e.preventDefault(); confirm() }}>
              <p className='bg-accent text-accent-foreground rounded-lg px-3 py-2 text-xs'>
                Prototype: no email is sent. Your code is <b className='tabular font-mono'>{demoCode}</b>
              </p>
              <label className='block'>
                <span className='text-sm font-semibold'>6-digit code</span>
                <Input inputMode='numeric' autoComplete='one-time-code' maxLength={6} className='tabular mt-1.5 h-11 font-mono tracking-[0.3em]'
                  value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
              </label>
              <Button type='submit' variant='brand' className='h-12 w-full rounded-2xl text-[15px] font-bold' disabled={code.length !== 6 || !!busy}>
                <BadgeCheck /> Verify
              </Button>
            </form>
          )}
        </div>
      ) : (
        <div className='mt-5'>
          {options.data ? <PreferencesForm value={prefs} onChange={setPrefs} options={options.data} /> : <LoadingBlock />}
          <Button variant='brand' size='lg' className='mt-8 h-12 w-full rounded-2xl text-base font-bold' disabled={!!busy} onClick={finish}>
            {busy ? 'Saving' : 'Join the League'}
          </Button>
          <p className='text-muted-foreground mt-2 text-center text-xs'>You can change these any time in your profile.</p>
        </div>
      )}
    </div>
  )
}
