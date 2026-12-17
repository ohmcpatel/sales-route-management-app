'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TrackingSheet } from '@/components/sheet/tracking-sheet'
import { fetcher, localToday, type DayResponse } from '@/lib/client'

export function DailySheetView({ employeeId, initialDate }: { employeeId?: string; initialDate?: string }) {
  const [date, setDate] = useState(initialDate ?? localToday())
  const scope = employeeId ? `&employeeId=${employeeId}` : ''
  const { data, isLoading, error } = useSWR<DayResponse>(`/api/day?date=${date}${scope}`, fetcher)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sheet-date">Sheet date</Label>
          <Input
            id="sheet-date"
            type="date"
            value={date}
            max={localToday()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="w-44 font-mono"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()} disabled={!data}>
            <Printer aria-hidden /> Print / PDF
          </Button>
          <Button
            nativeButton={false}
            render={<a href={`/api/day/export?date=${date}${scope}`} download />}
          >
            <Download aria-hidden /> Export Excel
          </Button>
        </div>
      </div>

      {data && (
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-7 print:hidden">
          {(
            [
              ['Businesses', data.totals.businesses],
              ['Skipped', data.totals.skipped],
              ['Intros', data.totals.intro],
              ['Pres', data.totals.pres],
              ['Scans', data.totals.scan],
              ['DL', data.totals.dl],
              ['DD', data.totals.dd],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 bg-card px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-mono text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {isLoading && <Skeleton className="h-[640px] w-full" />}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {data && <TrackingSheet day={data} />}
    </div>
  )
}
