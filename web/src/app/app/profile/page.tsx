'use client'

import { useEffect, useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { BadgeCheck, ChevronRight, LogOut, Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { BadgeIcon } from '@/components/app/league-bits'
import { Dock } from '@/components/app/phone'
import { PreferencesForm, type Prefs } from '@/components/app/preferences-form'
import { ErrorBlock, LoadingBlock, SectionTitle } from '@/components/app/states'
import { Button } from '@/components/ui/button'
import { api, invalidate, setStudentId } from '@/lib/api'
import { rupees } from '@/lib/format'
import { useAction, useApi } from '@/lib/use-api'

export default function ProfilePage() {
  const router = useRouter()
  const me = useApi<any>('/me')
  const league = useApi<any>('/league')
  const past = useApi<any[]>('/orders')
  const options = useApi<any>('/options')
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [dirty, setDirty] = useState(false)
  const { busy, run } = useAction()
  const { resolvedTheme, setTheme } = useTheme()

  useEffect(() => {
    if (me.data && !dirty) {
      const d = me.data
      setPrefs({ veg: d.veg, dislikes: d.dislikes, cuisines: d.cuisines, budget_max: d.budget_max })
    }
  }, [me.data, dirty])

  if (me.loading && !me.data) return <LoadingBlock rows={3} />
  if (me.error) return <ErrorBlock message={me.error.message} onRetry={me.reload} />
  const d = me.data
  const a = league.data

  const save = () =>
    run('save', async () => {
      try {
        await api('/me/preferences', { method: 'PATCH', json: prefs })
        toast.success('Saved. Tiffin will use this from now on.')
        setDirty(false)
        invalidate()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })

  return (
    <div className='space-y-6'>
      <section className='tile p-4'>
        <div className='flex items-center gap-3.5'>
          <span className='bg-primary grid size-16 shrink-0 place-items-center rounded-full text-2xl font-extrabold text-white'>{d.name[0]}</span>
          <div className='min-w-0 flex-1'>
            <p className='flex items-center gap-1.5'>
              <span className='truncate text-[19px] font-extrabold tracking-tight'>{d.name}</span>
              {d.verified && <BadgeCheck className='fill-success size-5 shrink-0 text-white' aria-label='Verified student' />}
            </p>
            <p className='text-muted-foreground truncate text-[13px]'>{d.email ?? 'No email yet'}</p>
            <p className='text-muted-foreground text-[13px]'>
              {d.hostel_gate}, {d.hostel_name}
            </p>
          </div>
          {a?.badge && <BadgeIcon badge={a.badge.key} size='lg' />}
        </div>
        {a?.enrolled && (
          <dl className='mt-4 grid grid-cols-3 divide-x border-t pt-3.5 text-center'>
            {[
              [String(a.streak), 'week streak'],
              [String(a.streak_orders), 'orders in it'],
              [rupees(a.rewards_total_rs), 'earned']
            ].map(([v, k]) => (
              <div key={k}>
                <dd className='tabular text-[20px] font-extrabold tracking-tight'>{v}</dd>
                <dt className='text-muted-foreground text-[12px]'>{k}</dt>
              </div>
            ))}
          </dl>
        )}
      </section>

      <nav className='tile divide-y' aria-label='Your account'>
        <Item href='/app/orders' art='bag' title='Your orders' sub={past.data?.length ? `Last from ${past.data[0].restaurant_name}` : 'Nothing yet'} />
        <Item href='/app/rewards' art='gift' title='Rewards' sub={a ? `${a.rewards.filter((r: any) => !r.used).length} ready to use` : ' '} />
        <Item href='/app/wallet' art='tiffin' title='Tiffin wallet' sub='Meals are paid from here' />
        <Item href='/app/attendance' art='flame' title='Streak partner' sub={d.partner?.name ?? 'None yet'} />
      </nav>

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

      <div className='grid grid-cols-2 gap-2.5'>
        <Button variant='outline' className='h-12 rounded-2xl' onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
          {resolvedTheme === 'dark' ? <Sun /> : <Moon />} {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
        </Button>
        <Button
          variant='outline'
          className='h-12 rounded-2xl'
          onClick={() => {
            setStudentId(null)
            router.replace('/app/start')
          }}
        >
          <LogOut /> Switch student
        </Button>
      </div>

      {dirty && (
        <Dock>
          <Button variant='brand' className='h-12 w-full rounded-2xl text-base font-bold' disabled={!!busy} onClick={save}>
            {busy ? 'Saving' : 'Save changes'}
          </Button>
        </Dock>
      )}
    </div>
  )
}

function Item({ href, art, title, sub }: { href: string; art: string; title: string; sub: string }) {
  return (
    <Link href={href} className='flex items-center gap-3 px-3.5 py-2.5'>
      <Art name={art} size={40} />
      <span className='min-w-0 flex-1'>
        <span className='block text-[14.5px] leading-tight font-extrabold'>{title}</span>
        <span className='text-muted-foreground block truncate text-[12.5px]'>{sub}</span>
      </span>
      <ChevronRight className='text-muted-foreground size-5' />
    </Link>
  )
}
