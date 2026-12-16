'use client'

import { useEffect, useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { BadgeCheck, LogOut, Moon, Sun, Users } from 'lucide-react'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'

import { PreferencesForm, type Prefs } from '@/components/app/preferences-form'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { api, invalidate, setStudentId } from '@/lib/api'
import { useAction, useApi } from '@/lib/use-api'

export default function ProfilePage() {
  const router = useRouter()
  const me = useApi<any>('/me')
  const options = useApi<any>('/options')
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [dirty, setDirty] = useState(false)
  const { busy, run } = useAction()
  const { resolvedTheme, setTheme } = useTheme()

  useEffect(() => {
    if (me.data && !dirty) {
      const d = me.data
      setPrefs({ veg: d.veg, dislikes: d.dislikes, cuisines: d.cuisines, budget_max: d.budget_max, max_meals_per_week: d.max_meals_per_week })
    }
  }, [me.data, dirty])

  if (me.loading && !me.data) return <LoadingBlock rows={3} />
  if (me.error) return <ErrorBlock message={me.error.message} onRetry={me.reload} />
  const d = me.data

  const save = () =>
    run('save', async () => {
      try {
        await api('/me/preferences', { method: 'PATCH', json: prefs })
        toast.success('Saved. Your flagged meals are updated.')
        setDirty(false)
        invalidate()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })

  return (
    <div className='space-y-6 pb-20'>
      <section className='bg-card flex items-center gap-4 rounded-3xl border p-4'>
        <span className='bg-primary text-primary-foreground grid size-14 place-items-center rounded-full text-xl font-extrabold'>{d.name[0]}</span>
        <div className='min-w-0 flex-1'>
          <p className='truncate text-lg font-extrabold'>{d.name}</p>
          <p className='text-muted-foreground truncate text-sm'>{d.email ?? 'No email yet'}</p>
          <p className='text-muted-foreground text-xs'>
            {d.hostel_name} · deliveries at {d.hostel_gate}
          </p>
        </div>
        {d.verified && <BadgeCheck className='text-success size-6 shrink-0' aria-label='Verified student' />}
      </section>

      <section className='bg-card flex items-center gap-3 rounded-2xl border p-3.5'>
        <Users className='text-muted-foreground size-5' />
        <p className='flex-1 text-sm'>
          Streak partner: <b>{d.partner?.name ?? 'none yet'}</b>
        </p>
        <Button size='sm' variant='ghost' render={<Link href='/app/attendance' />}>
          Manage
        </Button>
      </section>

      <section>
        <SectionTitle>Food preferences</SectionTitle>
        {prefs && options.data ? (
          <PreferencesForm
            value={prefs}
            onChange={p => {
              setPrefs(p)
              setDirty(true)
            }}
            options={options.data}
          />
        ) : (
          <LoadingBlock rows={2} />
        )}
      </section>

      <section className='space-y-2'>
        <SectionTitle>App</SectionTitle>
        <Button variant='outline' className='h-11 w-full justify-start' onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
          {resolvedTheme === 'dark' ? <Sun /> : <Moon />} {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
        </Button>
        <Button
          variant='outline'
          className='h-11 w-full justify-start'
          onClick={() => {
            setStudentId(null)
            router.replace('/app/start')
          }}
        >
          <LogOut /> Switch student
        </Button>
      </section>

      {dirty && (
        <div className='fixed inset-x-0 bottom-[76px] z-30 mx-auto max-w-[440px] px-4 lg:absolute'>
          <Button variant='brand' className='h-12 w-full text-base shadow-lg' disabled={!!busy} onClick={save}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      )}
    </div>
  )
}
