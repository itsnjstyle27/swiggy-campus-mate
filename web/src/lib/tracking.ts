// A placed order being delivered. The campus clock stands still in the demo, so the ride plays in real time, sped up:
// one second on screen is about a minute on the road.

import { useEffect, useState } from 'react'

export type Tracked = {
  id: number
  restaurantId: string
  restaurant: string
  items: { id: string; name: string; quantity: number }[]
  paid: number
  eta: number
  placedAt: string
  started: number // Date.now()
}
const KEY = 'league.tracking'
const RIDE_S = 40

export const STAGES = [
  { at: 0, title: 'Order confirmed', sub: 'The restaurant has your order' },
  { at: 0.12, title: 'Being prepared', sub: 'Your food is on the stove' },
  { at: 0.4, title: 'On the way', sub: 'Your rider has picked it up' },
  { at: 0.86, title: 'At the gate', sub: 'Walk down to collect it' },
  { at: 1, title: 'Delivered', sub: 'Enjoy your meal' }
]

export function startTracking(t: Omit<Tracked, 'started'>) {
  sessionStorage.setItem(KEY, JSON.stringify({ ...t, started: Date.now() }))
  window.dispatchEvent(new Event('league:tracking'))
}
export function stopTracking() {
  sessionStorage.removeItem(KEY)
  window.dispatchEvent(new Event('league:tracking'))
}

export function useTracking() {
  const [order, setOrder] = useState<Tracked | null>(null)
  const [now, setNow] = useState(0)
  useEffect(() => {
    const read = () => {
      try {
        setOrder(JSON.parse(sessionStorage.getItem(KEY) ?? 'null'))
      } catch {
        setOrder(null)
      }
      setNow(Date.now())
    }
    read()
    const events = ['league:tracking']
    const drop = () => stopTracking()
    events.forEach(e => window.addEventListener(e, read))
    window.addEventListener('league:student', drop)
    window.addEventListener('league:reset', drop)
    return () => {
      events.forEach(e => window.removeEventListener(e, read))
      window.removeEventListener('league:student', drop)
      window.removeEventListener('league:reset', drop)
    }
  }, [])
  const progress = order ? Math.min(1, Math.max(0, (now - order.started) / 1000 / RIDE_S)) : 0
  const running = Boolean(order) && progress < 1
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [running])
  const stage = STAGES.reduce((s, x, i) => (progress >= x.at ? i : s), 0)
  return { order, progress, stage, minutesLeft: order ? Math.max(0, Math.ceil(order.eta * (1 - progress))) : 0 }
}
