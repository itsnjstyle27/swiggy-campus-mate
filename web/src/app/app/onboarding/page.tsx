'use client'

import { useEffect, useState } from 'react'

import { useRouter } from 'next/navigation'

import { BadgeCheck, Mail } from 'lucide-react'
import { toast } from 'sonner'

import { Brand } from '@/components/app/brand'
import { PreferencesForm, type Prefs } from '@/components/app/preferences-form'
import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, setStudentId } from '@/lib/api'
import { useAction, useApi } from '@/lib/use-api'

export default function Onboarding() {
  const router = useRouter()
  const me = useApi<any>('/me')
  const options = useApi<any>('/options')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [demoCode, setDemoCode] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<Prefs>({ veg: false, dislikes: [], cuisines: [], budget_max: 149, max_meals_per_week: 3 })
  const { busy, run } = useAction()

  useEffect(() => {
    if (me.data) {
      setPrefs({ veg: me.data.veg, dislikes: me.data.dislikes, cuisines: me.data.cuisines, budget_max: me.data.budget_max, max_meals_per_week: me.data.max_meals_per_week })
      if (me.data.onboarded) router.replace('/app')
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
        toast.success("You're in. Here's this week.")
        // Full navigation so the app shell reloads the profile instead of bouncing back on stale "not onboarded" data.
        window.location.assign('/app')
      } catch (e) {
        toast.error((e as Error).message)
      }
    })

  return (
    <div className='pt-6'>
      <div className='flex items-center justify-between'>
        <Brand />
        <button
          type='button'
          className='text-muted-foreground text-xs font-semibold underline-offset-2 hover:underline'
          onClick={() => {
            setStudentId(null)
            router.replace('/app/start')
          }}
        >
          Not {me.data?.name?.split(' ')[0] ?? 'you'}? Switch
        </button>
      </div>
      <p className='text-muted-foreground mt-8 text-xs font-semibold'>Step {verified ? 2 : 1} of 2</p>
      <h1 className='mt-1 text-2xl font-extrabold tracking-tight'>{verified ? 'What do you skip at the mess?' : 'Verify you’re a student'}</h1>

      {!verified ? (
        <div className='mt-5 space-y-4'>
          <p className='text-muted-foreground text-sm'>
            Mess Shield and Attendance are for verified students on Swiggy Student Rewards. Use your college email.
          </p>
          <form className='bg-card space-y-3 rounded-2xl border p-4' onSubmit={e => { e.preventDefault(); send() }}>
            <label className='block'>
              <span className='text-sm font-semibold'>College email</span>
              <Input type='email' inputMode='email' autoComplete='email' className='mt-1.5 h-11' placeholder='you@college.edu'
                value={email} onChange={e => setEmail(e.target.value)} required />
            </label>
            <Button type='submit' variant='outline' className='h-11 w-full' disabled={!email || !!busy}>
              <Mail /> {demoCode ? 'Send a new code' : 'Send code'}
            </Button>
          </form>
          {demoCode && (
            <form className='bg-card space-y-3 rounded-2xl border p-4' onSubmit={e => { e.preventDefault(); confirm() }}>
              <p className='bg-accent text-accent-foreground rounded-lg px-3 py-2 text-xs'>
                Prototype: no email is sent. Your code is <b className='tabular font-mono'>{demoCode}</b>
              </p>
              <label className='block'>
                <span className='text-sm font-semibold'>6-digit code</span>
                <Input inputMode='numeric' autoComplete='one-time-code' maxLength={6} className='tabular mt-1.5 h-11 font-mono tracking-[0.3em]'
                  value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
              </label>
              <Button type='submit' variant='brand' className='h-11 w-full' disabled={code.length !== 6 || !!busy}>
                <BadgeCheck /> Verify
              </Button>
            </form>
          )}
        </div>
      ) : (
        <div className='mt-5'>
          {options.data ? <PreferencesForm value={prefs} onChange={setPrefs} options={options.data} /> : <LoadingBlock />}
          <Button variant='brand' size='lg' className='mt-8 h-12 w-full text-base' disabled={!!busy} onClick={finish}>
            {busy ? 'Saving…' : 'Show my week'}
          </Button>
          <p className='text-muted-foreground mt-2 text-center text-xs'>You can change these any time in your profile.</p>
        </div>
      )}
    </div>
  )
}
