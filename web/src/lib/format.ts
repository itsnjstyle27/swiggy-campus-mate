// Times from the backend are naive IST ISO strings (the simulated campus clock).

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function parse(iso: string) {
  return new Date(iso.length === 10 ? iso + 'T00:00:00' : iso)
}

export function rupees(n: number | null | undefined, opts: { sign?: boolean } = {}) {
  if (n === null || n === undefined || Number.isNaN(n)) return '-'
  const abs = Math.abs(n)
  const paise = abs % 1 ? 2 : 0
  const s = '₹' + abs.toLocaleString('en-IN', { minimumFractionDigits: paise, maximumFractionDigits: paise })
  if (opts.sign) return (n < 0 ? '−' : '+') + s
  return n < 0 ? '−' + s : s
}

export function time12(iso: string) {
  const d = parse(iso)
  let h = d.getHours()
  const m = d.getMinutes()
  const ap = h >= 12 ? 'pm' : 'am'
  h = h % 12 || 12
  return m ? `${h}:${String(m).padStart(2, '0')} ${ap}` : `${h} ${ap}`
}

export function dayDate(iso: string) {
  const d = parse(iso)
  return `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`
}

export function shortDate(iso: string) {
  const d = parse(iso)
  return `${d.getDate()} ${MON[d.getMonth()]}`
}

export function dayTime(iso: string) {
  return `${dayDate(iso)}, ${time12(iso)}`
}

/** "in 3h 20m", "in 2 days", "5h ago" relative to the campus clock. */
export function relative(iso: string, nowIso: string) {
  const diff = parse(iso).getTime() - parse(nowIso).getTime()
  const past = diff < 0
  const mins = Math.round(Math.abs(diff) / 60000)
  let s: string
  if (mins < 60) s = `${mins}m`
  else if (mins < 60 * 24) s = `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}`
  else s = `${Math.round(mins / 1440)} day${Math.round(mins / 1440) === 1 ? '' : 's'}`
  return past ? `${s} ago` : `in ${s}`
}

export function weekLabel(weekStart: string) {
  const a = parse(weekStart)
  const b = new Date(a.getTime() + 6 * 86400000)
  return `${a.getDate()} ${MON[a.getMonth()]} to ${b.getDate()} ${MON[b.getMonth()]}`
}

export function pct(x: number, digits = 0) {
  return `${(x * 100).toFixed(digits)}%`
}

export function cap(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

/** A deadline at midnight reads better as the last minute of the day before. */
export function deadline(iso: string) {
  const d = parse(iso)
  if (d.getHours() === 0 && d.getMinutes() === 0) d.setMinutes(-1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return dayTime(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`)
}
