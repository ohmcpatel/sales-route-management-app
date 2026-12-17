'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Flag, Loader2, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { RouteProgress } from '@/components/route/route-progress'
import { StopCard } from '@/components/route/stop-card'
import { VisitDialog, type VisitPayload } from '@/components/route/visit-dialog'
import { ZipStart } from '@/components/route/zip-start'
import { api, fetcher, localToday, type StopRow, type TerritoryRow } from '@/lib/client'
import { cn } from '@/lib/utils'

const TerritoryMap = dynamic(() => import('@/components/route/territory-map'), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
})

type TerritoryResponse = { territory: TerritoryRow | null; stops: StopRow[] }
type Filter = 'route' | 'done' | 'disqualified'

export function RouteWorkspace({ employeeId, readOnly = false }: { employeeId?: string; readOnly?: boolean }) {
  const key = employeeId ? `/api/territory?employeeId=${employeeId}` : '/api/territory'
  const { data, isLoading, mutate } = useSWR<TerritoryResponse>(key, fetcher)
  const [starting, setStarting] = useState(false)
  const [qualify, setQualify] = useState<{ total: number; remaining: number } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('route')
  const [visitStop, setVisitStop] = useState<StopRow | null>(null)
  const [saving, setSaving] = useState(false)
  const qualifyingRef = useRef(false)

  const territory = data?.territory ?? null
  const stops = useMemo(() => data?.stops ?? [], [data])

  const runQualification = useCallback(
    async (territoryId: string) => {
      if (qualifyingRef.current) return
      qualifyingRef.current = true
      try {
        let failures = 0
        for (let i = 0; i < 100; i++) {
          try {
            const r = await api<{ remaining: number; total: number; done: boolean }>(
              `/api/territory/${territoryId}/qualify`,
              { method: 'POST' },
            )
            setQualify({ total: r.total, remaining: r.remaining })
            failures = 0
            if (r.done) break
          } catch (err) {
            failures += 1
            if (failures >= 3) throw err
          }
        }
        await mutate()
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Qualification stopped')
      } finally {
        qualifyingRef.current = false
        setQualify(null)
      }
    },
    [mutate],
  )

  // Resume an interrupted qualification run (e.g. the rep refreshed mid-scan).
  useEffect(() => {
    if (!readOnly && territory?.status === 'qualifying') runQualification(territory.id)
  }, [territory?.id, territory?.status, readOnly, runQualification])

  async function startZip(zip: string) {
    setStarting(true)
    try {
      const r = await api<{ territory: TerritoryRow; found: number }>('/api/territory', { method: 'POST', json: { zip } })
      toast.success(`Found ${r.found} businesses in ${zip}. Qualifying now...`)
      await mutate()
      runQualification(r.territory.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not map that zip')
    } finally {
      setStarting(false)
    }
  }

  const patchStop = useCallback(
    async (id: string, body: Record<string, unknown>) => {
      const r = await api<{ stop: StopRow }>(`/api/stops/${id}`, { method: 'PATCH', json: body })
      await mutate(
        (prev) => (prev ? { ...prev, stops: prev.stops.map((s) => (s.id === id ? { ...s, ...r.stop } : s)) } : prev),
        { revalidate: Boolean(body.status === 'disqualified' || body.status === 'pending') },
      )
      return r.stop
    },
    [mutate],
  )

  const routed = stops.filter((s) => s.status === 'pending' || s.status === 'completed' || s.status === 'skipped')
  const pending = routed.filter((s) => s.status === 'pending').sort((a, b) => a.routeOrder - b.routeOrder)
  const worked = routed.filter((s) => s.status !== 'pending')
  const disqualified = stops.filter((s) => s.status === 'disqualified').sort((a, b) => (b.aiScore ?? 0) - (a.aiScore ?? 0))
  const nextStop = pending[0] ?? null
  const list = filter === 'route' ? pending : filter === 'done' ? worked : disqualified

  function selectNext(afterId: string) {
    const next = pending.find((s) => s.id !== afterId)
    if (next) setSelectedId(next.id)
  }

  async function skip(stop: StopRow) {
    try {
      await patchStop(stop.id, { status: 'skipped', visitDate: localToday() })
      selectNext(stop.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not skip')
    }
  }

  async function restore(stop: StopRow) {
    try {
      await patchStop(stop.id, { status: 'pending' })
      toast.success(`${stop.name} is back on the route`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update')
    }
  }

  async function saveVisit(payload: VisitPayload) {
    if (!visitStop) return
    setSaving(true)
    try {
      const wasPending = visitStop.status === 'pending'
      await patchStop(visitStop.id, {
        ...payload,
        status: 'completed',
        ...(wasPending ? { visitDate: localToday() } : {}),
      })
      toast.success(`${visitStop.name} logged`)
      if (wasPending) selectNext(visitStop.id)
      setVisitStop(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save visit')
    } finally {
      setSaving(false)
    }
  }

  async function closeTerritory(action: 'complete' | 'abandon') {
    if (!territory) return
    try {
      await api(`/api/territory/${territory.id}`, { method: 'PATCH', json: { action } })
      toast.success(action === 'complete' ? `Zip ${territory.zip} completed` : `Zip ${territory.zip} closed`)
      setSelectedId(null)
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not close zip')
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Loading route" />
      </div>
    )
  }

  if (!territory) {
    if (readOnly) {
      return <p className="p-6 text-sm text-muted-foreground">No open zip right now.</p>
    }
    return <ZipStart onStart={startZip} busy={starting} />
  }

  const isQualifying = territory.status === 'qualifying'
  const scanned = qualify ? qualify.total - qualify.remaining : 0

  return (
    <div className={cn('flex flex-1 flex-col lg:flex-row', readOnly ? 'h-[640px]' : 'lg:h-[calc(100dvh-57px)]')}>
      <section className="relative isolate z-0 h-[42dvh] shrink-0 border-b lg:h-auto lg:flex-1 lg:border-b-0 lg:border-r" aria-label="Territory map">
        <TerritoryMap
          boundary={territory.boundary}
          stops={stops}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id)
            const s = stops.find((x) => x.id === id)
            if (s) setFilter(s.status === 'pending' ? 'route' : s.status === 'disqualified' ? 'disqualified' : 'done')
            requestAnimationFrame(() => document.getElementById(`stop-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
          }}
          showDisqualified={filter === 'disqualified'}
        />
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex gap-3 rounded-md bg-card/95 px-3 py-1.5 text-xs shadow-sm">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-todo" aria-hidden />To visit</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-done" aria-hidden />Done</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted-foreground/60" aria-hidden />Skipped</span>
        </div>
      </section>

      <aside className="flex min-h-0 w-full flex-col bg-card lg:w-[420px]" aria-label="Stops">
        <div className="flex flex-col gap-3 border-b px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Zip</p>
              <h1 className="font-mono text-2xl font-semibold tracking-wider">{territory.zip}</h1>
            </div>
            {!readOnly && !isQualifying && (
              <div className="flex gap-1">
                <AlertDialog>
                  <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>
                    <X aria-hidden /> Close
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Close zip {territory.zip}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Your visits stay in history. Unvisited stops are left behind so you can start a new zip.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep working</AlertDialogCancel>
                      <AlertDialogAction onClick={() => closeTerritory('abandon')}>Close zip</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button size="sm" onClick={() => closeTerritory('complete')} disabled={pending.length > 0} className="bg-done text-primary-foreground hover:bg-done/90">
                  <Flag aria-hidden /> Finish
                </Button>
              </div>
            )}
          </div>

          {isQualifying ? (
            <div className="flex flex-col gap-2 rounded-lg bg-accent px-3 py-3 text-sm text-accent-foreground" aria-live="polite">
              <span className="flex items-center gap-2 font-medium">
                <Sparkles className="size-4 animate-pulse" aria-hidden />
                AI is qualifying businesses
              </span>
              <RouteProgress done={scanned} total={qualify?.total ?? stops.length} />
              <span className="text-xs leading-relaxed opacity-80">
                Checking each business against your ideal customer profile. Keep this tab open.
              </span>
            </div>
          ) : (
            <>
              <RouteProgress done={worked.length} total={routed.length} />
              <p className="text-xs text-muted-foreground">
                {stops.length} found · {routed.length} qualified · {disqualified.length} filtered out
              </p>
            </>
          )}

          {!isQualifying && (
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-sm" role="tablist" aria-label="Stop filter">
              {(
                [
                  ['route', `To visit ${pending.length}`],
                  ['done', `Done ${worked.length}`],
                  ['disqualified', `Filtered ${disqualified.length}`],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  onClick={() => setFilter(value)}
                  className={cn(
                    'rounded-md px-2 py-1.5 transition-colors',
                    filter === value ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Stop list">
          {isQualifying &&
            Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="border-b px-4 py-3">
                <Skeleton className="h-10 w-full" />
              </li>
            ))}
          {!isQualifying && list.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-muted-foreground">
              {filter === 'route'
                ? routed.length
                  ? 'Every stop is worked. Hit Finish to close this zip.'
                  : 'No qualified businesses here. Check the Filtered tab or adjust the profile with the AI coach.'
                : filter === 'done'
                  ? 'Nothing worked yet. Start with the Next stop.'
                  : 'Nothing was filtered out.'}
            </li>
          )}
          {!isQualifying &&
            list.map((s) => (
              <StopCard
                key={s.id}
                stop={s}
                selected={s.id === selectedId}
                isNext={s.id === nextStop?.id}
                readOnly={readOnly}
                onSelect={() => setSelectedId(s.id === selectedId ? null : s.id)}
                onComplete={() => setVisitStop(s)}
                onSkip={() => skip(s)}
                onRestore={() => restore(s)}
              />
            ))}
        </ul>
      </aside>

      <VisitDialog stop={visitStop} saving={saving} onClose={() => setVisitStop(null)} onSave={saveVisit} />
    </div>
  )
}
