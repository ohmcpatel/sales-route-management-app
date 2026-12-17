import type { Contact } from './db/schema'

export const SHEET_COLUMNS = [
  'Company',
  'Address',
  '# Emp Shift/Total',
  'Manager/ Owner',
  'Customer',
  'Intro',
  'Pres',
  'Scan',
  'DL',
  'DD',
  'CB/FB',
  'Payroll',
  'Notes',
] as const

export const MIN_SHEET_ROWS = 19

export type SheetRow = {
  company: string
  address: string
  emp: string
  managerOwner: string
  customer: string
  intro: boolean
  pres: boolean
  scan: boolean
  dl: boolean
  dd: boolean
  cbfb: boolean
  payroll: string
  notes: string
}

type VisitLike = {
  name: string
  address: string | null
  empCount: string | null
  managerOwner: string | null
  notes: string | null
  contacts: Contact[] | null
}

/** One sheet row per person talked to; business details sit on the first row like the paper form. */
export function buildSheetRows(visits: VisitLike[]): SheetRow[] {
  const rows: SheetRow[] = []
  for (const v of visits) {
    const contacts = v.contacts?.length ? v.contacts : [null]
    contacts.forEach((c, i) => {
      const first = i === 0
      const notes = [first ? v.notes : '', c?.note].filter(Boolean).join(' - ')
      rows.push({
        company: first ? v.name : '',
        address: first ? (v.address ?? '').split(',')[0] : '',
        emp: first ? (v.empCount ?? '') : '',
        managerOwner: first ? (v.managerOwner ?? '') : '',
        customer: c?.name ?? '',
        intro: Boolean(c?.intro),
        pres: Boolean(c?.pres),
        scan: Boolean(c?.scan),
        dl: Boolean(c?.dl),
        dd: Boolean(c?.dd),
        cbfb: Boolean(c?.cbfb),
        payroll: c?.payroll ?? '',
        notes,
      })
    })
  }
  while (rows.length < MIN_SHEET_ROWS) {
    rows.push({
      company: '', address: '', emp: '', managerOwner: '', customer: '',
      intro: false, pres: false, scan: false, dl: false, dd: false, cbfb: false,
      payroll: '', notes: '',
    })
  }
  return rows
}

export function formatSheetDateServer(date: string) {
  const d = new Date(`${date}T12:00:00Z`)
  const month = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  return `${month}. ${d.getUTCDate()}. ${d.getUTCFullYear()}`
}
