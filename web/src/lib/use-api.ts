'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { api, ApiError } from './api'

export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(Boolean(path))
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!path) return
    const n = ++seq.current
    setLoading(true)
    try {
      const d = await api<T>(path)
      if (n === seq.current) {
        setData(d)
        setError(null)
      }
    } catch (e) {
      if (n === seq.current) setError(e as ApiError)
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [path])

  useEffect(() => {
    load()
    const on = () => load()
    window.addEventListener('league:invalidate', on)
    window.addEventListener('league:student', on)
    return () => {
      window.removeEventListener('league:invalidate', on)
      window.removeEventListener('league:student', on)
    }
  }, [load])

  return { data, error, loading, reload: load, setData }
}

/** Run a mutation with a busy flag; errors are returned, not thrown. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null)
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(key)
    try {
      return await fn()
    } finally {
      setBusy(null)
    }
  }, [])
  return { busy, run }
}
