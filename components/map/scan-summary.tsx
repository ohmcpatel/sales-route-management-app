'use client'

import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ScanStats } from '@/app/api/zip/[zip]/route'

export function ScanSummary({
  scan,
  complexes,
  grouped,
  ungrouped,
  rescanning,
  onRescan,
}: {
  scan: ScanStats | null
  complexes: number
  grouped: number
  ungrouped: number
  rescanning: boolean
  onRescan: () => void
}) {
  const items = [
    { label: 'Businesses', value: grouped + ungrouped },
    { label: 'Complexes', value: complexes },
    { label: 'In a complex', value: grouped },
    { label: 'Ungrouped', value: ungrouped },
    { label: 'Duplicates removed', value: scan?.duplicatesRemoved ?? 0 },
  ]
  return (
    <section aria-label="Search results summary" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {scan
            ? `Scanned ${scan.tiles} map tile${scan.tiles === 1 ? '' : 's'} via ${scan.source}`
            : 'Search details unavailable'}
        </p>
        <Button size="xs" variant="outline" onClick={onRescan} disabled={rescanning}>
          {rescanning ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {rescanning ? 'Rescanning...' : 'Rescan'}
        </Button>
      </div>
      <dl className="grid grid-cols-5 gap-2">
        {items.map((i) => (
          <div key={i.label} className="flex flex-col gap-0.5">
            <dt className="text-[11px] leading-tight text-muted-foreground">{i.label}</dt>
            <dd className="font-mono text-sm font-semibold">{i.value}</dd>
          </div>
        ))}
      </dl>
      {scan && !scan.complete && (
        <p role="status" className="flex gap-2 rounded-lg bg-destructive/10 px-2.5 py-2 text-xs leading-relaxed text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Results are incomplete: {scan.tilesFailed} of {scan.tiles} map areas did not respond. Rescan to fill the gaps.
          </span>
        </p>
      )}
      {scan?.boundarySource && scan.boundarySource !== 'census-zcta' && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          The official zip boundary was unavailable, so an approximate area was searched.
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Listings come from OpenStreetMap. Businesses not mapped there will not appear; add them with a pin.
      </p>
    </section>
  )
}
