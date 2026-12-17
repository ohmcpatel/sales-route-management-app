import { countStages, type Stage } from './loa'

export type LogLike = {
  outcome: string
  isSale: boolean
  stage: string
  durationSeconds: number
}

export type DayStats = {
  doors: number
  contacts: number
  sales: number
  scans: number
  funnel: Record<Stage, number>
  callbacks: number
  totalSeconds: number
  avgSeconds: number
  closeRate: number
}

/** A "contact" is any visit where you actually spoke with someone. */
export function computeStats(logs: LogLike[]): DayStats {
  const doors = logs.length
  const contacts = logs.filter((l) => l.outcome !== 'no_contact').length
  const sales = logs.filter((l) => l.isSale).length
  const funnel = countStages(logs.map((l) => l.stage))
  const scans = funnel.scan
  const callbacks = logs.filter((l) => l.outcome === 'callback').length
  const totalSeconds = logs.reduce((s, l) => s + (l.durationSeconds || 0), 0)
  const timed = logs.filter((l) => l.durationSeconds > 0)
  return {
    doors,
    contacts,
    sales,
    scans,
    funnel,
    callbacks,
    totalSeconds,
    avgSeconds: timed.length ? Math.round(totalSeconds / timed.length) : 0,
    closeRate: contacts ? sales / contacts : 0,
  }
}

export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export function todayLocal() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function shiftDate(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function prettyDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export const OUTCOME_LABELS: Record<string, string> = {
  no_contact: 'No one available',
  not_interested: 'Not interested',
  callback: 'Callback',
  pitched: 'Pitched',
  sale: 'Sale',
}

const NON_PROSPECT_CATEGORIES =
  /^amenity=(bicycle_rental|car_sharing|taxi|ferry_terminal|boat_rental|scooter_rental|kick-scooter_rental|car_rental|luggage_locker|parcel_locker|shower|dog_toilet|lounger|bureau_de_change|payment_terminal|ticket_validator)$/

export function isProspectCategory(category: string | null | undefined) {
  return !category || !NON_PROSPECT_CATEGORIES.test(category)
}

export function formatCategory(category: string | null | undefined) {
  if (!category) return ''
  const value = category.includes('=') ? category.split('=')[1] : category
  const words = value.replace(/[_;-]+/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : ''
}

export const STATUS_LABELS: Record<string, string> = {
  new: 'Not visited',
  visited: 'Visited',
  callback: 'Callback',
  sale: 'Sale',
  not_interested: 'Not interested',
}
