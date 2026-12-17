import type { DayReport, FieldLog, Place } from '@/lib/db/schema'
import type { DayStats } from '@/lib/stats'

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  const data = await res.json().catch(() => null)
  if (res.status === 401 && typeof window !== 'undefined') {
    window.location.href = '/sign-in'
  }
  if (!res.ok) throw new ApiError(data?.error ?? 'Request failed. Please try again.', res.status)
  return data as T
}

export const fetcher = <T,>(url: string) => api<T>(url)

export type Goals = { contactGoal: number; salesGoal: number; scanGoal: number }
export type Stop = { id: string; position: number; place: Place }
export type DayData = {
  date: string
  logs: FieldLog[]
  stops: Stop[]
  report: DayReport | null
  goals: Goals
  stats: DayStats
}
export type Membership = {
  teamId: string
  role: 'member' | 'lead' | 'manager'
  teamName: string
  joinCode: string
} | null
export type Me = { user: { id: string; name: string; email: string }; goals: Goals; membership: Membership }

export const ROLE_LABELS = { member: 'Member', lead: 'Team lead', manager: 'Manager' } as const
