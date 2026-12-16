'use client'

import { useRef, useState } from 'react'

import { Camera, Copy, ImageUp, Keyboard, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { api, invalidate } from '@/lib/api'
import { cap } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'] as const
export type MenuGrid = Record<string, string[]>[]

const emptyGrid = (): MenuGrid => DAYS.map(() => ({ breakfast: [], lunch: [], snacks: [], dinner: [] }))
const toText = (d: string[] | undefined) => (d ?? []).join(', ')
const fromText = (t: string) =>
  t
    .split(/[,\n]/)
    .map(x => x.trim())
    .filter(Boolean)
const MAX_PHOTO_MB = 8

/** Shown when nobody has added this week's mess menu yet. */
export function MenuSetup({ which, canCopy }: { which: string; canCopy: boolean }) {
  const meta = useApi<any>('/meta')
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [draft, setDraft] = useState<{ grid: MenuGrid; source: 'photo' | 'typed'; notes?: string | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const aiReady = meta.data?.ai_menu_reader

  const onPhoto = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast.error('Pick a photo (JPG, PNG or WebP).')
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) return toast.error(`That photo is over ${MAX_PHOTO_MB} MB. Try a smaller one.`)
    setReading(true)
    try {
      const fd = new FormData()
      fd.append('photo', file)
      const res = await api<any>('/menu/read', { method: 'POST', body: fd })
      setDraft({ grid: res.days, source: 'photo', notes: res.notes })
      toast.success(`Read ${res.filled_cells} meals. Check them before saving.`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const copy = async () => {
    setBusy(true)
    try {
      await api('/menu/copy-last-week', { method: 'POST', json: { which } })
      toast.success("Copied last week's menu. Fix any dish that changed.")
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (!draft) return
    setBusy(true)
    try {
      await api('/menu/save', { method: 'POST', json: { which, days: draft.grid, source: draft.source } })
      toast.success('Menu saved for your whole hostel. Thanks!')
      setDraft(null)
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (draft) {
    return (
      <div className='space-y-4'>
        <div className='bg-accent text-accent-foreground rounded-2xl p-3.5 text-sm'>
          <b>Check the menu.</b> Fix anything the photo got wrong. Separate dishes with commas. Everyone in your hostel will see this.
          {draft.notes && <p className='mt-1 text-xs opacity-80'>Note from the reader: {draft.notes}</p>}
        </div>
        <MenuEditor grid={draft.grid} onChange={grid => setDraft({ ...draft, grid })} />
        <div className='bg-background/95 sticky bottom-[76px] flex gap-2 py-2 backdrop-blur'>
          <Button variant='outline' className='h-11 flex-1' onClick={() => setDraft(null)} disabled={busy}>
            Cancel
          </Button>
          <Button variant='brand' className='h-11 flex-[2]' onClick={save} disabled={busy}>
            {busy && <Loader2 className='animate-spin' />} Save menu
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className='bg-card rounded-3xl border p-5 text-center'>
      <div className='bg-accent text-primary mx-auto grid size-14 place-items-center rounded-2xl'>
        <Camera className='size-7' />
      </div>
      <h2 className='mt-3 text-lg font-extrabold'>Add {which === 'next' ? 'next' : 'this'} week&apos;s mess menu</h2>
      <p className='text-muted-foreground mx-auto mt-1 max-w-xs text-sm'>
        Snap the menu on the mess notice board. We read it and find the meals you&apos;re likely to skip. One photo covers your whole hostel.
      </p>
      <input
        ref={fileRef}
        type='file'
        accept='image/jpeg,image/png,image/webp,image/gif'
        capture='environment'
        className='sr-only'
        aria-label='Mess menu photo'
        onChange={e => onPhoto(e.target.files?.[0])}
      />
      <div className='mt-5 grid gap-2'>
        <Button variant='brand' className='h-11' disabled={reading || !aiReady} onClick={() => fileRef.current?.click()}>
          {reading ? <Loader2 className='animate-spin' /> : <ImageUp />}
          {reading ? 'Reading the menu…' : 'Upload a photo'}
        </Button>
        {canCopy && (
          <Button variant='outline' className='h-11' disabled={busy || reading} onClick={copy}>
            <Copy /> Same as last week
          </Button>
        )}
        <Button variant='ghost' className='h-11' disabled={reading} onClick={() => setDraft({ grid: emptyGrid(), source: 'typed' })}>
          <Keyboard /> Type it in
        </Button>
      </div>
      {meta.data && !aiReady && (
        <p className='text-muted-foreground mt-3 flex items-start gap-1.5 text-left text-xs'>
          <Sparkles className='mt-0.5 size-3.5 shrink-0' />
          Photo reading uses Claude and isn&apos;t set up on this server yet. You can still copy last week or type the menu.
        </p>
      )}
    </div>
  )
}

export function MenuEditor({ grid, onChange }: { grid: MenuGrid; onChange: (g: MenuGrid) => void }) {
  const set = (day: number, meal: string, text: string) => {
    const next = grid.map((d, i) => (i === day ? { ...d, [meal]: fromText(text) } : d))
    onChange(next)
  }
  return (
    <div className='space-y-3'>
      {grid.map((d, i) => (
        <fieldset key={i} className='bg-card rounded-2xl border p-3'>
          <legend className='px-1 text-sm font-bold'>{DAYS[i]}</legend>
          <div className='grid gap-2'>
            {MEALS.map(meal => (
              <label key={meal} className='grid grid-cols-[72px_1fr] items-start gap-2'>
                <span className={cn('pt-2 text-xs font-semibold', meal === 'lunch' || meal === 'dinner' ? '' : 'text-muted-foreground')}>
                  {cap(meal)}
                </span>
                <Textarea
                  rows={1}
                  defaultValue={toText(d[meal])}
                  onBlur={e => set(i, meal, e.target.value)}
                  placeholder={meal === 'lunch' || meal === 'dinner' ? 'e.g. Rajma, Rice, Roti' : 'Optional'}
                  className='min-h-9 resize-none py-1.5 text-sm'
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
