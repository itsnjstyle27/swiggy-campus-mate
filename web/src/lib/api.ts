// Thin client for the FastAPI backend (proxied at /api by next.config.ts).

export class ApiError extends Error {
  status: number
  mcpAuth: boolean
  constructor(message: string, status: number, mcpAuth = false) {
    super(message)
    this.status = status
    this.mcpAuth = mcpAuth
  }
}

const KEY = 'league.student'

export function getStudentId(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(KEY)
}

export function setStudentId(id: string | null) {
  if (id) window.localStorage.setItem(KEY, id)
  else window.localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('league:student'))
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) }
  const sid = getStudentId()
  if (sid) headers['X-Student-Id'] = sid
  let body = init.body
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(init.json)
  }
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, headers, body, cache: 'no-store' })
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running on port 8000?", 0)
  }
  const source = res.headers.get('X-Swiggy-Source')
  if (source) {
    const savedAt = Number(res.headers.get('X-Swiggy-Saved-At')) || null
    window.dispatchEvent(new CustomEvent('league:source', { detail: { source, savedAt } }))
  }
  const text = await res.text()
  const data = text ? safeJson(text) : null
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : Array.isArray(data?.detail) ? data.detail[0]?.msg : null
    throw new ApiError(detail || `Something went wrong (${res.status}).`, res.status, Boolean(data?.mcp_auth))
  }
  return data as T
}

function safeJson(t: string) {
  try {
    return JSON.parse(t)
  } catch {
    return { detail: t.slice(0, 200) }
  }
}

/** Tell every mounted view to refetch (after a mutation or a clock change). */
export function invalidate() {
  window.dispatchEvent(new Event('league:invalidate'))
}
