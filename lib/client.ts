import type { Contact } from './db/schema'
import type { DayTotals } from './stats'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(url, {
    ...rest,
    credentials: 'include',
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`)
  return data as T
}

export const fetcher = <T>(url: string) => api<T>(url)

export function localToday() {
  const d = new Date()
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 10)
}

export function formatSheetDate(date: string) {
  const d = new Date(`${date}T12:00:00`)
  const month = d.toLocaleString('en-US', { month: 'short' })
  return `${month}. ${d.getDate()}. ${d.getFullYear()}`
}

export function formatLongDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function appleMapsUrl(stop: { lat: number; lng: number; name: string; address?: string | null }) {
  const params = new URLSearchParams({
    daddr: `${stop.lat},${stop.lng}`,
    q: stop.name,
    dirflg: 'd',
  })
  return `https://maps.apple.com/?${params.toString()}`
}

export function googleMapsUrl(stop: { lat: number; lng: number }) {
  return `https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}`
}

export type SessionUser = {
  id: string
  name: string
  role: 'rep' | 'manager'
  badgeId: string | null
  dailyGoal: number
  hasManagerPassword: boolean
  managerUnlocked: boolean
}

export type StopStatus = 'unscored' | 'pending' | 'completed' | 'skipped' | 'disqualified'

export type StopRow = {
  id: string
  territoryId: string
  name: string
  category: string | null
  address: string | null
  phone: string | null
  website: string | null
  lat: number
  lng: number
  routeOrder: number
  aiStatus: string
  aiScore: number | null
  aiReason: string | null
  status: StopStatus
  visitDate: string | null
  empCount: string | null
  managerOwner: string | null
  notes: string | null
  contacts: Contact[]
}

export type TerritoryRow = {
  id: string
  zip: string
  status: 'qualifying' | 'active' | 'completed' | 'abandoned'
  boundary: GeoJSON.Geometry | null
  centerLat: number | null
  centerLng: number | null
  createdAt: string
}

export type DayResponse = {
  date: string
  employee: { id: string; name: string; badgeId: string | null; dailyGoal: number }
  zips: string[]
  totals: DayTotals
  visits: StopRow[]
  skipped: StopRow[]
}

export type HistoryResponse = {
  days: (DayTotals & { date: string })[]
  territories: {
    id: string
    zip: string
    status: string
    createdAt: string
    completedAt: string | null
    found: number
    qualified: number
    done: number
    completed: number
  }[]
}

export function progressColor(pct: number) {
  const clamped = Math.max(0, Math.min(1, pct))
  return `color-mix(in oklch, var(--done) ${Math.round(clamped * 100)}%, var(--todo))`
}
