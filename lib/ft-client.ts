'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { mutate } from 'swr'
import { api } from './client'
import type { BusinessStatus, PersonStatus, VisitOutcome } from './fieldtrack'

export type BusinessRow = {
  id: string
  name: string
  address: string | null
  city: string | null
  zip: string | null
  category: string | null
  phone: string | null
  lat: number
  lng: number
  status: BusinessStatus
  doNotReturn: boolean
  visitCount: number
  lastVisitedAt: string | null
  lastVisitedByName: string | null
  nextFollowUpAt: string | null
  interestLevel: string
  managerAttitude: string
  lastOutcome: string | null
  isSample: boolean
}

export type PersonRow = {
  id: string
  name: string
  position: string | null
  relation: 'owner' | 'manager' | 'employee'
  status: PersonStatus
  interestLevel: string
  wantsSignup: boolean
  wantsFollowUp: boolean
  followUpDate: string | null
  notes: string | null
  contactInfo: string | null
  contactHidden: boolean
  updatedAt: string
}

export type VisitRow = {
  id: string
  outcome: VisitOutcome
  notes: string | null
  empCount: string | null
  followUpAt: string | null
  visitDate: string
  visitedAt: string
  editedAt: string | null
  editedByName: string | null
  employeeId: string
  repName: string
  canEdit: boolean
  people: { id: string; personName: string; status: PersonStatus; intro: boolean; notes: string | null }[]
}

export type Profile = {
  business: BusinessRow & {
    state: string
    website: string | null
    managerName: string | null
    managerTitle: string | null
    payrollOffered: string
    directDeposit: string
    empCount: string | null
    opportunity: string | null
    notes: string | null
    createdByName: string | null
  }
  visits: VisitRow[]
  people: PersonRow[]
  followUps: { id: string; dueAt: string; reason: string | null; status: string; personName: string | null; repName: string }[]
  history: { id: string; fromStatus: string | null; toStatus: string; note: string | null; changedAt: string; repName: string }[]
}

export type VisitPayload = {
  clientId: string
  businessId: string
  businessName: string
  outcome: VisitOutcome
  notes?: string | null
  followUpAt?: string | null
  visitedAt: string
  visitDate: string
  profile?: Record<string, string | undefined>
  people: Record<string, unknown>[]
}

const QUEUE_KEY = 'fieldtrack-visit-queue'
let queueCache: VisitPayload[] | null = null
const listeners = new Set<() => void>()

function readQueue(): VisitPayload[] {
  if (queueCache) return queueCache
  try {
    queueCache = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]')
  } catch {
    queueCache = []
  }
  return queueCache!
}

function writeQueue(next: VisitPayload[]) {
  queueCache = next
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next))
  listeners.forEach((l) => l())
}

const EMPTY: VisitPayload[] = []

export function usePendingVisits() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    readQueue,
    () => EMPTY,
  )
}

let flushing = false

export async function flushQueue() {
  if (flushing || typeof navigator === 'undefined' || !navigator.onLine) return
  flushing = true
  try {
    for (const item of [...readQueue()]) {
      try {
        const { businessName: _name, ...body } = item
        await api('/api/visits', { method: 'POST', json: body })
        writeQueue(readQueue().filter((q) => q.clientId !== item.clientId))
      } catch (err) {
        const status = (err as { status?: number }).status
        if (status && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
          writeQueue(readQueue().filter((q) => q.clientId !== item.clientId))
        } else break
      }
    }
  } finally {
    flushing = false
    refreshAll()
  }
}

export async function submitVisit(payload: VisitPayload): Promise<'saved' | 'queued'> {
  writeQueue([...readQueue().filter((q) => q.clientId !== payload.clientId), payload])
  try {
    const { businessName: _name, ...body } = payload
    await api('/api/visits', { method: 'POST', json: body })
    writeQueue(readQueue().filter((q) => q.clientId !== payload.clientId))
    refreshAll()
    return 'saved'
  } catch (err) {
    const status = (err as { status?: number }).status
    if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      writeQueue(readQueue().filter((q) => q.clientId !== payload.clientId))
      throw err
    }
    return 'queued'
  }
}

export function refreshAll() {
  mutate((key) => typeof key === 'string' && /^\/api\/(businesses|follow-ups|dashboard|sales-territories)/.test(key))
}

export function useQueueSync() {
  useEffect(() => {
    flushQueue()
    const onOnline = () => flushQueue()
    window.addEventListener('online', onOnline)
    const timer = setInterval(flushQueue, 30_000)
    return () => {
      window.removeEventListener('online', onOnline)
      clearInterval(timer)
    }
  }, [])
}

export function formatWhen(iso: string | null) {
  if (!iso) return 'Never'
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

export function formatDay(iso: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(iso))
}

export function toLocalInput(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function navUrls(b: { lat: number; lng: number; name: string; address?: string | null }) {
  const q = encodeURIComponent([b.name, b.address].filter(Boolean).join(', '))
  return {
    apple: `https://maps.apple.com/?daddr=${b.lat},${b.lng}&q=${q}`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`,
  }
}
