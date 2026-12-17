'use client'

// One cart for the whole app, as on Swiggy: it holds one restaurant's dishes and survives moving between screens.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Dish = { id: string; name: string; price: number; isVeg: boolean; restaurantId: string; restaurantName: string }
export type Line = { dish: Dish; qty: number }
type Cart = {
  lines: Line[]
  count: number
  total: number
  restaurant: { id: string; name: string } | null
  clash: Dish | null // a dish from another restaurant, waiting for "replace the cart?"
  add: (d: Dish) => void
  remove: (id: string) => void
  qty: (id: string) => number
  fill: (lines: Line[]) => void
  clear: () => void
  settleClash: (replace: boolean) => void
}

const Ctx = createContext<Cart | null>(null)
const KEY = 'league.cart'
export const MAX_QTY = 5

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<Line[]>([])
  const [clash, setClash] = useState<Dish | null>(null)

  useEffect(() => {
    try {
      setLines(JSON.parse(sessionStorage.getItem(KEY) ?? '[]'))
    } catch {
      // a cart that can't be read starts empty
    }
    const drop = () => setLines([]) // another student, or a reset demo: not their cart
    window.addEventListener('league:student', drop)
    window.addEventListener('league:reset', drop)
    return () => {
      window.removeEventListener('league:student', drop)
      window.removeEventListener('league:reset', drop)
    }
  }, [])
  useEffect(() => sessionStorage.setItem(KEY, JSON.stringify(lines)), [lines])

  const put = useCallback(
    (d: Dish) => setLines(c => (c.some(l => l.dish.id === d.id) ? c.map(l => (l.dish.id === d.id ? { ...l, qty: Math.min(MAX_QTY, l.qty + 1) } : l)) : [...c, { dish: d, qty: 1 }])),
    []
  )
  const value = useMemo<Cart>(
    () => ({
      lines,
      clash,
      count: lines.reduce((s, l) => s + l.qty, 0),
      total: lines.reduce((s, l) => s + l.qty * l.dish.price, 0),
      restaurant: lines[0] ? { id: lines[0].dish.restaurantId, name: lines[0].dish.restaurantName } : null,
      add: d => (lines.length && lines[0].dish.restaurantId !== d.restaurantId ? setClash(d) : put(d)),
      remove: id => setLines(c => c.map(l => (l.dish.id === id ? { ...l, qty: l.qty - 1 } : l)).filter(l => l.qty > 0)),
      qty: id => lines.find(l => l.dish.id === id)?.qty ?? 0,
      fill: setLines,
      clear: () => setLines([]),
      settleClash: replace => {
        if (replace && clash) setLines([{ dish: clash, qty: 1 }])
        setClash(null)
      }
    }),
    [lines, clash, put]
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCart() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCart needs CartProvider')
  return c
}
