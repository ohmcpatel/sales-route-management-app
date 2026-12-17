'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FieldLog } from '@/lib/db/schema'
import { STAGE_LABELS } from '@/lib/loa'
import { computeStats, formatDuration, OUTCOME_LABELS } from '@/lib/stats'
import { cn } from '@/lib/utils'

function time(iso: string | Date) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function OutcomeBadge({ outcome }: { outcome: string }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        outcome === 'sale' && 'bg-sale text-sale-foreground',
        outcome === 'pitched' && 'bg-accent text-accent-foreground',
        outcome === 'callback' && 'bg-secondary text-secondary-foreground ring-1 ring-foreground/15',
        (outcome === 'not_interested' || outcome === 'no_contact') && 'bg-muted text-muted-foreground',
      )}
    >
      {OUTCOME_LABELS[outcome] ?? outcome}
    </span>
  )
}

type Props = {
  logs: FieldLog[]
  onEdit?: (log: FieldLog) => void
  onDelete?: (log: FieldLog) => void
}

export function LogTable({ logs, onEdit, onDelete }: Props) {
  const s = computeStats(logs)
  const editable = Boolean(onEdit || onDelete)
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-[960px] border-collapse text-sm">
        <thead>
          <tr className="border-b bg-muted/60 text-left text-xs text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">#</th>
            <th scope="col" className="px-3 py-2 font-medium">Time</th>
            <th scope="col" className="px-3 py-2 font-medium">Business</th>
            <th scope="col" className="px-3 py-2 font-medium">Spoke with</th>
            <th scope="col" className="px-3 py-2 font-medium">Employees</th>
            <th scope="col" className="px-3 py-2 font-medium">Outcome</th>
            <th scope="col" className="px-3 py-2 font-medium">Reached</th>
            <th scope="col" className="px-3 py-2 font-medium">Duration</th>
            <th scope="col" className="px-3 py-2 font-medium">Notes</th>
            {editable && (
              <th scope="col" className="px-3 py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {logs.map((l, i) => (
            <tr key={l.id} className="border-b align-top last:border-b-0 even:bg-muted/25">
              <td className="px-3 py-2 font-mono text-xs text-muted-foreground tabular-nums">{i + 1}</td>
              <td className="px-3 py-2 font-mono text-xs whitespace-nowrap tabular-nums">{time(l.createdAt)}</td>
              <td className="px-3 py-2 font-medium">{l.placeName}</td>
              <td className="px-3 py-2">
                {l.contactName || <span className="text-muted-foreground">-</span>}
                {l.contactRole && <span className="block text-xs text-muted-foreground">{l.contactRole}</span>}
              </td>
              <td className="px-3 py-2 font-mono tabular-nums">{l.employeeCount ?? '-'}</td>
              <td className="px-3 py-2">
                <OutcomeBadge outcome={l.outcome} />
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{STAGE_LABELS[l.stage]}</td>
              <td className="px-3 py-2 font-mono tabular-nums">{l.durationSeconds ? formatDuration(l.durationSeconds) : '-'}</td>
              <td className="max-w-64 px-3 py-2 text-pretty text-muted-foreground">{l.notes || '-'}</td>
              {editable && (
                <td className="px-2 py-1">
                  <div className="flex justify-end gap-1">
                    {onEdit && (
                      <Button variant="ghost" size="icon-sm" onClick={() => onEdit(l)} aria-label={`Edit ${l.placeName}`}>
                        <Pencil />
                      </Button>
                    )}
                    {onDelete && (
                      <Button variant="ghost" size="icon-sm" onClick={() => onDelete(l)} aria-label={`Delete ${l.placeName}`}>
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
        {logs.length > 0 && (
          <tfoot>
            <tr className="border-t-2 bg-muted/60 font-medium">
              <td className="px-3 py-2" colSpan={4}>
                Totals: {s.doors} doors, {s.contacts} talked to
              </td>
              <td className="px-3 py-2 font-mono tabular-nums">
                {logs.reduce((n, l) => n + (l.employeeCount ?? 0), 0) || '-'}
              </td>
              <td className="px-3 py-2">{s.sales} sales</td>
              <td className="px-3 py-2 whitespace-nowrap">{s.scans} scans</td>
              <td className="px-3 py-2 font-mono tabular-nums">{formatDuration(s.totalSeconds)}</td>
              <td className="px-3 py-2" colSpan={editable ? 2 : 1} />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

export function logsToCsv(logs: FieldLog[]) {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = ['Date', 'Time', 'Business', 'Spoke with', 'Role', 'Employees', 'Outcome', 'Sale', 'Reached', 'Duration (min)', 'Notes']
  const rows = logs.map((l) => [
    l.logDate,
    time(l.createdAt),
    l.placeName,
    l.contactName,
    l.contactRole,
    l.employeeCount,
    OUTCOME_LABELS[l.outcome],
    l.isSale ? 'Yes' : 'No',
      STAGE_LABELS[l.stage],
    (l.durationSeconds / 60).toFixed(1),
    l.notes,
  ])
  return [header, ...rows].map((r) => r.map(esc).join(',')).join('\n')
}
