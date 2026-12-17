'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Skeleton } from '@/components/ui/skeleton'
import { fetcher } from '@/lib/api'
import { formatPerOne, formatRate, STAGE_SHORT, type Loa } from '@/lib/loa'

const RANGES = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const

export function LoaPanel({ date }: { date: string }) {
  const [days, setDays] = useState<number>(30)
  const { data } = useSWR<Loa & { start: string; end: string }>(`/api/loa?date=${date}&days=${days}`, fetcher)

  return (
    <section aria-labelledby="loa-heading" className="flex flex-col gap-5 rounded-xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="loa-heading" className="font-medium">
            Law of averages
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">Each step divided by the one before it.</p>
        </div>
        <div role="group" aria-label="LOA range" className="flex rounded-lg border p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              aria-pressed={days === r.days}
              onClick={() => setDays(r.days)}
              className={
                days === r.days
                  ? 'rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground'
                  : 'rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground'
              }
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <Skeleton className="h-56" />
      ) : (
        <>
          <ol className="flex flex-col gap-3">
            {data.steps.map((step) => {
              const pct = step.rate === null ? 0 : Math.min(100, step.rate * 100)
              return (
                <li key={step.to} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm">
                      {STAGE_SHORT[step.from]} <span className="text-muted-foreground">to</span> {STAGE_SHORT[step.to]}
                    </span>
                    <span className="flex items-baseline gap-2">
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {step.toCount}/{step.fromCount}
                      </span>
                      <span className="w-14 text-right font-mono text-lg font-semibold tabular-nums">{formatRate(step.rate)}</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              )
            })}
          </ol>
          <p className="border-t pt-4 text-sm leading-relaxed text-muted-foreground">
            {data.businessesPerScan === null ? (
              'Log visits with their furthest stage to see how many businesses one scan takes.'
            ) : (
              <>
                One scan takes about <span className="font-mono font-semibold text-foreground">{formatPerOne(data.businessesPerScan)}</span>{' '}
                businesses at this LOA.
              </>
            )}
          </p>
        </>
      )}
    </section>
  )
}
