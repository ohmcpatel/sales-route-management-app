'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { Skeleton } from '@/components/ui/skeleton'
import { RouteProgress } from '@/components/route/route-progress'
import { fetcher, formatLongDate, type HistoryResponse } from '@/lib/client'

export function HistoryView({ employeeId, sheetHref }: { employeeId?: string; sheetHref: (date: string) => string }) {
  const scope = employeeId ? `?employeeId=${employeeId}` : ''
  const { data, isLoading } = useSWR<HistoryResponse>(`/api/history${scope}`, fetcher)

  if (isLoading || !data) return <Skeleton className="h-80 w-full" />

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="flex flex-col gap-3" aria-labelledby="days-heading">
        <h2 id="days-heading" className="text-sm font-medium">Days in the field</h2>
        {data.days.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No visits logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {['Date', 'Businesses', 'Skipped', 'Intro', 'Pres', 'Scan', 'DL', 'DD', ''].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 text-left font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d.date} className="border-b last:border-0">
                    <td className="px-3 py-2.5 font-medium">{formatLongDate(d.date)}</td>
                    {[d.businesses, d.skipped, d.intro, d.pres, d.scan, d.dl, d.dd].map((v, i) => (
                      <td key={i} className="px-3 py-2.5 font-mono tabular-nums">{v}</td>
                    ))}
                    <td className="px-3 py-2.5 text-right">
                      <Link href={sheetHref(d.date)} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                        Sheet
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="zips-heading">
        <h2 id="zips-heading" className="text-sm font-medium">Zip codes</h2>
        {data.territories.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No zips yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.territories.map((t) => (
              <li key={t.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-base font-semibold tracking-wider">{t.zip}</span>
                  <span className="text-xs capitalize text-muted-foreground">
                    {t.status === 'abandoned' ? 'Closed' : t.status} · {formatLongDate(String(t.createdAt).slice(0, 10))}
                  </span>
                </div>
                <RouteProgress done={t.done} total={t.qualified} />
                <p className="text-xs text-muted-foreground">
                  {t.found} found · {t.qualified} qualified · {t.completed} visited
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
