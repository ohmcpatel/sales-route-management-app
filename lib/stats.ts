import type { Contact } from './db/schema'

export const FUNNEL = ['intro', 'pres', 'scan', 'dl', 'dd'] as const
export type FunnelKey = (typeof FUNNEL)[number]

export const FUNNEL_LABELS: Record<FunnelKey | 'cbfb', string> = {
  intro: 'Intro',
  pres: 'Pres',
  scan: 'Scan',
  dl: 'DL',
  dd: 'DD',
  cbfb: 'CB/FB',
}

export type DayTotals = {
  businesses: number
  skipped: number
  intro: number
  pres: number
  scan: number
  dl: number
  dd: number
  cbfb: number
}

export function emptyTotals(): DayTotals {
  return { businesses: 0, skipped: 0, intro: 0, pres: 0, scan: 0, dl: 0, dd: 0, cbfb: 0 }
}

export function addStopToTotals(
  totals: DayTotals,
  stop: { status: string; contacts: Contact[] | null },
) {
  if (stop.status === 'completed') totals.businesses += 1
  if (stop.status === 'skipped') totals.skipped += 1
  for (const c of stop.contacts ?? []) {
    if (c.intro) totals.intro += 1
    if (c.pres) totals.pres += 1
    if (c.scan) totals.scan += 1
    if (c.dl) totals.dl += 1
    if (c.dd) totals.dd += 1
    if (c.cbfb) totals.cbfb += 1
  }
  return totals
}

export function emptyContact(): Contact {
  return {
    name: '',
    intro: false,
    pres: false,
    scan: false,
    dl: false,
    dd: false,
    cbfb: false,
    payroll: '',
    note: '',
  }
}

export function sanitizeContacts(input: unknown): Contact[] {
  if (!Array.isArray(input)) return []
  return input.slice(0, 40).map((raw) => {
    const c = (raw ?? {}) as Record<string, unknown>
    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
    return {
      name: str(c.name, 80),
      intro: Boolean(c.intro),
      pres: Boolean(c.pres),
      scan: Boolean(c.scan),
      dl: Boolean(c.dl),
      dd: Boolean(c.dd),
      cbfb: Boolean(c.cbfb),
      payroll: str(c.payroll, 40),
      note: str(c.note, 300),
    }
  })
}
