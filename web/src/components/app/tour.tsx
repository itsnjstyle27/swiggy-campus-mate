'use client'

// The guided demo. It drives the real app: each step finds a real button on the screen, points at it and taps it,
// so what plays is the product working, not a recording. Pause it and the same steps wait for your own tap.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { useRouter } from 'next/navigation'

import { ChevronLeft, ChevronRight, Loader2, Pause, Play, X } from 'lucide-react'
import { toast } from 'sonner'

import { Art } from '@/components/app/art'
import { scaleOf, usePhone } from '@/components/app/phone'
import { api, invalidate, setStudentId } from '@/lib/api'
import { CHAPTERS, type Chapter, type Step } from '@/lib/tour'
import { cn } from '@/lib/utils'

type Run = { chapter: Chapter; i: number; all: boolean }
type Tour = {
  run: Run | null
  step: Step | null
  playing: boolean
  loading: string | null
  lost: boolean
  finished: string[]
  spot: HTMLElement | null
  tapping: boolean
  start: (key: string, all?: boolean) => void
  toggle: () => void
  next: () => void
  replay: () => void
  stop: () => void
}
const Ctx = createContext<Tour | null>(null)
export const useTour = () => useContext(Ctx)!

/** Long enough to read the line at an easy pace. */
const readTime = (say: string) => Math.max(2200, 900 + say.split(' ').length * 265)
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const target = (key: string) =>
  [...document.querySelectorAll<HTMLElement>(`.phone-screen [data-tour~="${key}"]`)].find(el => el.getBoundingClientRect().width > 0 && !(el as HTMLButtonElement).disabled) ?? null

function bringIntoView(el: HTMLElement) {
  const behavior = calm() ? 'auto' : 'smooth'
  const scrolls = (v: string) => v === 'auto' || v === 'scroll'
  for (let box = el.parentElement; box && !box.classList.contains('phone-screen'); box = box.parentElement) {
    const css = getComputedStyle(box)
    const r = el.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    const k = scaleOf(box)
    if (scrolls(css.overflowY) && box.scrollHeight > box.clientHeight + 4) box.scrollTo({ top: box.scrollTop + (r.top - b.top) / k - Math.max(16, (b.height - r.height) / k / 2), behavior })
    if (scrolls(css.overflowX) && box.scrollWidth > box.clientWidth + 4) box.scrollTo({ left: box.scrollLeft + (r.left - b.left) / k - Math.max(16, (b.width - r.width) / k / 2), behavior })
  }
}

export function TourProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [run, setRun] = useState<Run | null>(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState<string | null>(null)
  const [lost, setLost] = useState(false)
  const [finished, setFinished] = useState<string[]>([])
  const [spot, setSpot] = useState<HTMLElement | null>(null)
  const [tapping, setTapping] = useState(false)

  const start = useCallback(
    async (key: string, all = false) => {
      const chapter = CHAPTERS.find(c => c.key === key)
      if (!chapter) return
      setLoading(key)
      setRun(null)
      setSpot(null)
      setLost(false)
      try {
        // Every story starts on the same Tuesday evening, so it plays the same way each time.
        await api('/demo/reset', { method: 'POST' })
        router.push(chapter.start)
        setStudentId(chapter.student)
        window.dispatchEvent(new Event('league:reset'))
        invalidate()
        setPlaying(true)
        setRun({ chapter, i: 0, all })
      } catch (e) {
        toast.error((e as Error).message)
      } finally {
        setLoading(null)
      }
    },
    [router]
  )

  const stop = useCallback(() => {
    setRun(null)
    setPlaying(false)
    setSpot(null)
    setLost(false)
  }, [])

  const next = useCallback(() => {
    if (!run) return
    if (run.i + 1 < run.chapter.steps.length) return setRun({ ...run, i: run.i + 1 })
    setFinished(f => [...new Set([...f, run.chapter.key])])
    const following = CHAPTERS[CHAPTERS.indexOf(run.chapter) + 1]
    if (run.all && following) start(following.key, true)
    else stop()
  }, [run, start, stop])

  const replay = useCallback(() => {
    if (run) start(run.chapter.key, run.all)
  }, [run, start])

  // One step: go to its screen, wait for the thing it points at, then read, tap and move on.
  useEffect(() => {
    if (!run) return
    const step = run.chapter.steps[run.i]
    let dead = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const wait = (ms: number) => new Promise<void>(ok => timers.push(setTimeout(ok, ms)))
    const play = async () => {
      setSpot(null)
      setTapping(false)
      setLost(false)
      let el: HTMLElement | null = null
      for (let t = 0; t < 12000 && !dead && !el; t += 120) {
        el = target(step.find)
        if (!el) await wait(120)
      }
      if (dead) return
      if (!el) {
        setLost(true)
        setPlaying(false)
        return
      }
      bringIntoView(el)
      for (let t = 0, last = NaN; t < 1400 && !dead; t += 90) {
        const top = el.getBoundingClientRect().top
        if (top === last && t > 250) break
        last = top
        await wait(90)
      }
      if (dead) return
      el = target(step.find) ?? el
      setSpot(el)
      if (!playing) return
      await wait(step.hold ?? readTime(step.say))
      if (dead) return
      if (step.look) return next()
      setTapping(true)
      await wait(620)
      if (dead) return
      setTapping(false)
      ;(target(step.find) ?? el).click()
      await wait(350)
      if (!dead) next()
    }
    play()
    return () => {
      dead = true
      timers.forEach(clearTimeout)
    }
    // `next` follows `run`, so listing it would only restart the same step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, playing])

  // Paused: the viewer's own tap on the highlighted button moves the story on.
  useEffect(() => {
    if (!spot || playing || !run || run.chapter.steps[run.i].look) return
    const on = (e: MouseEvent) => {
      if (spot.contains(e.target as Node)) setTimeout(next, 300)
    }
    document.addEventListener('click', on, true)
    return () => document.removeEventListener('click', on, true)
  }, [spot, playing, run, next])

  // "Play the demo" on the landing page opens the app with ?demo=1.
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current || !new URLSearchParams(window.location.search).has('demo')) return
    asked.current = true
    start(CHAPTERS[0].key, true)
  }, [start])

  const value = useMemo<Tour>(
    () => ({ run, step: run ? run.chapter.steps[run.i] : null, playing, loading, lost, finished, spot, tapping, start, next, replay, stop, toggle: () => setPlaying(p => !p) }),
    [run, playing, loading, lost, finished, spot, tapping, start, next, replay, stop]
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/* ------------------------------------------------------------------ inside the phone: the highlight and the tap */

export function TourSpot() {
  const { screen } = usePhone()
  const { run, step, spot, tapping, playing, lost } = useTour()
  const ring = useRef<HTMLDivElement>(null)
  const [low, setLow] = useState(false)

  useEffect(() => {
    if (!spot || !screen) return
    let id = 0
    const follow = () => {
      const r = spot.getBoundingClientRect()
      const s = screen.getBoundingClientRect()
      const box = ring.current
      if (box) {
        const k = scaleOf(screen)
        const top = (r.top - s.top) / k
        const left = Math.max(5, (r.left - s.left) / k - 4)
        box.style.opacity = !spot.isConnected || r.width === 0 ? '0' : '1'
        box.style.transform = `translate(${left}px, ${top - 4}px)`
        box.style.width = `${Math.min(s.width / k - left - 5, (r.right - s.left) / k + 4 - left)}px`
        box.style.height = `${r.height / k + 8}px`
        box.style.borderRadius = `${Math.min(26, (parseFloat(getComputedStyle(spot).borderRadius) || 12) + 4)}px`
        setLow(r.top - s.top + r.height / 2 > s.height / 2)
      }
      id = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [spot, screen])

  if (!run) return null
  return (
    <>
      {spot && (
        <div
          ref={ring}
          aria-hidden
          className='pointer-events-none absolute top-0 left-0 z-[70] shadow-[0_0_0_2.5px_#fff,0_0_0_5px_#ff5200,0_0_0_2000px_rgb(2_6_12/0.24)] transition-opacity duration-200'
        >
          {tapping && (
            <span className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'>
              <span className='absolute -inset-3 rounded-full bg-[#ff5200]/60' style={{ animation: 'tap-ring 0.6s ease-out both' }} />
              <span className='relative block size-9 rounded-full border-2 border-white bg-[#02060c]/45 shadow-lg' />
            </span>
          )}
        </div>
      )}
      <div className={cn('absolute inset-x-3 z-[71] frame:hidden', low ? 'top-3' : 'bottom-3')}>
        <div className='rounded-2xl bg-[#1e1f24] p-3.5 text-white shadow-2xl'>
          <p className='text-[14px] leading-snug font-semibold'>{lost ? 'Take it from here, or press play to carry on.' : step?.say}</p>
          <div className='mt-2 flex items-center gap-3'>
            <Ticks className='flex-1' light />
            <Controls light />
          </div>
          {!playing && !lost && !step?.look && <p className='mt-1.5 text-xs text-white/70'>Paused. Tap the highlighted button yourself to go on.</p>}
        </div>
      </div>
    </>
  )
}

function Ticks({ className, light }: { className?: string; light?: boolean }) {
  const { run } = useTour()
  if (!run) return null
  return (
    <span className={cn('flex gap-1', className)} role='img' aria-label={`Step ${run.i + 1} of ${run.chapter.steps.length}`}>
      {run.chapter.steps.map((_, i) => (
        <span key={i} className={cn('h-1 flex-1 rounded-full transition-colors duration-300', i <= run.i ? 'bg-primary' : light ? 'bg-white/20' : 'bg-foreground/12')} />
      ))}
    </span>
  )
}

function Controls({ light }: { light?: boolean }) {
  const t = useTour()
  const btn = cn('grid size-9 place-items-center rounded-full transition-colors', light ? 'hover:bg-white/15' : 'hover:bg-foreground/8')
  return (
    <span className='flex items-center gap-1'>
      <button type='button' className={btn} onClick={t.replay} aria-label='Replay this story'>
        <ChevronLeft className='size-5' />
      </button>
      <button type='button' className='bg-primary grid size-10 place-items-center rounded-full text-white' onClick={t.toggle} aria-label={t.playing ? 'Pause' : 'Play'}>
        {t.playing ? <Pause className='size-[18px] fill-current' /> : <Play className='size-[18px] translate-x-px fill-current' />}
      </button>
      <button
        type='button'
        className={btn}
        aria-label='Next step'
        onClick={() => {
          if (!t.step?.look && !t.lost && t.spot) t.spot.click()
          if (t.playing || t.step?.look || t.lost || !t.spot) t.next()
        }}
      >
        <ChevronRight className='size-5' />
      </button>
      <button type='button' className={btn} onClick={t.stop} aria-label='Close the guided demo'>
        <X className='size-[18px]' />
      </button>
    </span>
  )
}

/* ------------------------------------------------------------------ beside the phone: the five stories */

export function Stories({ onStart }: { onStart?: () => void }) {
  const t = useTour()
  return (
    <ol className='space-y-1.5'>
      {CHAPTERS.map(c => {
        const on = t.run?.chapter.key === c.key
        const done = t.finished.includes(c.key)
        return (
          <li key={c.key} className={cn('rounded-3xl transition-colors', on && 'bg-card shadow-[0_12px_32px_-16px_#02060c33]')}>
            <button
              type='button'
              disabled={t.loading !== null}
              onClick={() => {
                onStart?.()
                t.start(c.key)
              }}
              aria-current={on ? 'step' : undefined}
              className={cn('flex w-full items-center gap-3 rounded-3xl p-2 pr-3 text-left', !on && 'hover:bg-foreground/5')}
            >
              <Art name={c.art} size={46} eager />
              <span className='min-w-0 flex-1'>
                <span className='block text-[14.5px] leading-tight font-extrabold'>{c.title}</span>
                <span className='text-muted-foreground mt-0.5 block text-[12.5px] leading-snug'>{c.line}</span>
              </span>
              {t.loading === c.key ? (
                <Loader2 className='text-primary size-4 animate-spin' />
              ) : (
                !on && <Play aria-label={done ? 'Played' : undefined} className={cn('size-4 shrink-0', done ? 'text-success fill-success' : 'text-muted-foreground')} />
              )}
            </button>
            {on && (
              <div className='px-4 pb-4'>
                <p className='min-h-[6.9rem] pt-1 pb-3 text-[19px] leading-snug font-bold tracking-tight' aria-live='polite'>
                  {t.lost ? 'Take it from here. The app is yours to try.' : t.step?.say}
                </p>
                <Ticks />
                <div className='mt-2 flex items-center justify-between'>
                  <span className='text-muted-foreground text-xs'>{t.playing ? 'Playing' : t.step?.look ? 'Paused' : 'Paused. Tap it yourself.'}</span>
                  <Controls />
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
