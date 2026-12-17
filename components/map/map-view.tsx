'use client'

import { Building2, CalendarPlus, Loader2, MapPin, Move, Plus, Search, Store } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import useSWR from 'swr'
import { useField } from '@/components/field/field-provider'
import { useRefreshField } from '@/components/field/log-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, fetcher, type DayData } from '@/lib/api'
import { PLACE_STATUSES, type Place, type PlaceStatus } from '@/lib/db/schema'
import { formatCategory, isProspectCategory, prettyDate, shiftDate, STATUS_LABELS, todayLocal } from '@/lib/stats'
import { cn } from '@/lib/utils'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { ScanStats } from '@/app/api/zip/[zip]/route'
import { COMPLEX_TYPES, type ComplexType } from '@/lib/complex-labels'
import { ComplexMembership, ComplexPanel, type PlacePatch } from './complex-panel'
import { ScanSummary } from './scan-summary'
import { STATUS_COLORS } from './status-colors'

const PlaceMap = dynamic(() => import('./place-map'), {
  ssr: false,
  loading: () => <div className="flex size-full items-center justify-center text-sm text-muted-foreground">Loading map...</div>,
})

type ZipData = {
  zip: string
  center: [number, number]
  bbox: [number, number, number, number]
  boundary: Feature<Polygon | MultiPolygon> | null
  scan: ScanStats | null
  places: Place[]
}

export function MapView() {
  const router = useRouter()
  const params = useSearchParams()
  const zip = params.get('zip') ?? ''
  const kind = params.get('kind') === 'complex' ? 'complex' : 'business'
  const [zipInput, setZipInput] = useState(zip)
  const [planDate, setPlanDate] = useState(todayLocal())
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<PlaceStatus | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [movable, setMovable] = useState(false)
  const [dropMode, setDropMode] = useState(false)
  const [drop, setDrop] = useState<{ lat: number; lng: number } | null>(null)
  const { openLog } = useField()
  const refresh = useRefreshField()

  const [rescanning, setRescanning] = useState(false)

  const zipKey = /^\d{5}$/.test(zip) ? `/api/zip/${zip}` : null
  const { data, error, isLoading, mutate } = useSWR<ZipData>(zipKey, fetcher, { revalidateOnFocus: false })
  const { data: day, mutate: mutateDay } = useSWR<DayData>(`/api/day?date=${planDate}`, fetcher)

  const plannedIds = useMemo(() => new Set(day?.stops.map((s) => s.place.id) ?? []), [day])
  const { businesses, complexes, membersOf } = useMemo(() => {
    const all = data?.places ?? []
    const businesses = all.filter((p) => p.kind === 'business' && isProspectCategory(p.category))
    const complexes = all.filter((p) => p.kind === 'complex')
    const membersOf = new Map<string, Place[]>()
    for (const b of businesses) {
      if (!b.complexId) continue
      const list = membersOf.get(b.complexId) ?? []
      list.push(b)
      membersOf.set(b.complexId, list)
    }
    complexes.sort((a, b) => (membersOf.get(b.id)?.length ?? 0) - (membersOf.get(a.id)?.length ?? 0) || a.name.localeCompare(b.name))
    return { businesses, complexes, membersOf }
  }, [data])
  const groupedCount = businesses.filter((b) => b.complexId && complexes.some((c) => c.id === b.complexId)).length

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matches = (p: Place) =>
      (statusFilter === 'all' || p.status === statusFilter) &&
      (!q || p.name.toLowerCase().includes(q) || (p.address ?? '').toLowerCase().includes(q))
    if (kind === 'business') return businesses.filter(matches)
    return complexes.filter(
      (c) =>
        (!q || c.name.toLowerCase().includes(q) || (c.address ?? '').toLowerCase().includes(q) ||
          (membersOf.get(c.id) ?? []).some((m) => m.name.toLowerCase().includes(q))) &&
        (statusFilter === 'all' || (membersOf.get(c.id) ?? []).some((m) => m.status === statusFilter)),
    )
  }, [businesses, complexes, membersOf, kind, statusFilter, query])
  const selected = data?.places.find((p) => p.id === selectedId) ?? null

  async function rescan() {
    if (!zip) return
    setRescanning(true)
    try {
      const fresh = await api<ZipData>(`/api/zip/${zip}?refresh=1`)
      mutate(fresh, { revalidate: false })
      toast.success(`Rescanned ${zip}.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rescan failed.')
    } finally {
      setRescanning(false)
    }
  }

  function go(nextZip: string, nextKind = kind) {
    setSelectedId(null)
    setChecked(new Set())
    router.replace(`/app/map?zip=${nextZip}&kind=${nextKind}`)
  }

  function submitZip(e: React.FormEvent) {
    e.preventDefault()
    const z = zipInput.trim()
    if (!/^\d{5}$/.test(z)) {
      toast.error('Enter a 5-digit zip code.')
      return
    }
    go(z)
  }

  async function addToPlan(ids: string[]) {
    try {
      await api('/api/plan', { method: 'POST', json: { date: planDate, placeIds: ids } })
      toast.success(`Added ${ids.length} stop${ids.length === 1 ? '' : 's'} to ${prettyDate(planDate)}.`)
      setChecked(new Set())
      mutateDay()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add to plan.')
    }
  }

  async function updatePlace(p: Place, patch: PlacePatch) {
    const local: Partial<Place> = { ...patch }
    if (patch.complexId !== undefined) local.groupingLocked = true
    mutate(
      (d) =>
        d && {
          ...d,
          places: d.places.map((x) => {
            if (x.id === p.id) return { ...x, ...local }
            if (patch.confirmed && x.complexId === p.id) return { ...x, groupingLocked: true }
            return x
          }),
        },
      { revalidate: false },
    )
    try {
      await api(`/api/places/${p.id}`, { method: 'PATCH', json: patch })
      refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update.')
      mutate()
    }
  }

  function toggleCheck(id: string) {
    setChecked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  const err = error instanceof Error ? error.message : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <form onSubmit={submitZip} className="flex items-end gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="zip">Zip code</Label>
            <Input
              id="zip"
              inputMode="numeric"
              maxLength={5}
              value={zipInput}
              onChange={(e) => setZipInput(e.target.value.replace(/\D/g, ''))}
              placeholder="e.g. 78701"
              className="w-32 font-mono"
            />
          </div>
          <Button type="submit" disabled={isLoading}>
            {isLoading ? <Loader2 className="animate-spin" /> : <Search />}
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex rounded-lg border bg-card p-0.5" role="group" aria-label="Place type">
            {(['business', 'complex'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => zip && go(zip, k)}
                disabled={!zip}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm disabled:opacity-50',
                  kind === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {k === 'business' ? <Store className="size-4" /> : <Building2 className="size-4" />}
                {k === 'business' ? 'Businesses' : 'Shopping & office complexes'}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="plan-date">Plan stops for</Label>
            <select
              id="plan-date"
              value={planDate}
              onChange={(e) => setPlanDate(e.target.value)}
              className="h-8 rounded-lg border bg-card px-2 text-sm"
            >
              {Array.from({ length: 8 }, (_, i) => shiftDate(todayLocal(), i)).map((d, i) => (
                <option key={d} value={d}>
                  {i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : prettyDate(d)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!zip && (
        <div className="rounded-xl border border-dashed bg-card/50 px-4 py-16 text-center">
          <MapPin className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden />
          <p className="font-medium">Search a zip code to load businesses</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Pins are saved to your map, so visits and statuses stick between days.
          </p>
        </div>
      )}

      {err && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {err}{' '}
          <button className="underline" onClick={() => mutate()}>
            Try again
          </button>
        </p>
      )}

      {zip && !err && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="relative h-[55dvh] overflow-hidden rounded-xl border lg:h-[70dvh]">
            {data ? (
              <PlaceMap
                places={visible}
                bbox={data.bbox}
                boundary={data.boundary}
                plannedIds={plannedIds}
                selectedId={selectedId}
                movable={movable}
                dropMode={dropMode}
                onSelect={(p) => setSelectedId(p.id)}
                onMove={(p, lat, lng) => updatePlace(p, { lat, lng })}
                onDrop={(lat, lng) => {
                  setDrop({ lat, lng })
                  setDropMode(false)
                }}
              />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-5 animate-spin" aria-hidden />
                Finding {kind === 'complex' ? 'complexes' : 'businesses'} in {zip}... the first search can take a few seconds.
              </div>
            )}
            <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2">
              <Button
                size="sm"
                variant={dropMode ? 'default' : 'outline'}
                onClick={() => {
                  setDropMode((v) => !v)
                  setMovable(false)
                }}
                aria-pressed={dropMode}
              >
                <Plus /> {dropMode ? 'Tap the map...' : 'Add a pin'}
              </Button>
              <Button
                size="sm"
                variant={movable ? 'default' : 'outline'}
                onClick={() => {
                  setMovable((v) => !v)
                  setDropMode(false)
                }}
                aria-pressed={movable}
              >
                <Move /> {movable ? 'Drag pins, then tap done' : 'Adjust pins'}
              </Button>
            </div>
            <Legend />
          </div>

          <aside className="flex min-h-0 flex-col gap-3">
            {data && (
              <ScanSummary
                scan={data.scan}
                complexes={complexes.filter((c) => (membersOf.get(c.id)?.length ?? 0) > 0).length}
                grouped={groupedCount}
                ungrouped={businesses.length - groupedCount}
                rescanning={rescanning}
                onRescan={rescan}
              />
            )}

            {selected?.kind === 'complex' && (
              <ComplexPanel
                key={selected.id}
                complex={selected}
                members={membersOf.get(selected.id) ?? []}
                plannedIds={plannedIds}
                onUpdate={updatePlace}
                onSelect={setSelectedId}
                onPlan={addToPlan}
              />
            )}

            {selected?.kind === 'business' && (
              <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div>
                  <p className="font-semibold text-balance">{selected.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[formatCategory(selected.category), selected.address].filter(Boolean).join(' · ') || 'No address on file'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mark status">
                  {PLACE_STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={selected.status === s}
                      onClick={() => updatePlace(selected, { status: s })}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-xs',
                        selected.status === s ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
                      )}
                    >
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    onClick={() => openLog({ placeId: selected.id, placeName: selected.name })}
                  >
                    Log interaction
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={plannedIds.has(selected.id)}
                    onClick={() => addToPlan([selected.id])}
                  >
                    <CalendarPlus /> {plannedIds.has(selected.id) ? 'Planned' : 'Add to plan'}
                  </Button>
                </div>
                <ComplexMembership
                  place={selected}
                  complexes={complexes}
                  onUpdate={updatePlace}
                  onOpenComplex={setSelectedId}
                />
              </div>
            )}

            <div className="flex flex-col gap-2 rounded-xl border bg-card p-3">
              <div className="flex gap-2">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by name or address"
                  aria-label="Filter places"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as PlaceStatus | 'all')}
                  aria-label="Filter by status"
                  className="h-8 rounded-lg border bg-card px-2 text-sm"
                >
                  <option value="all">All</option>
                  {PLACE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {visible.length} {kind === 'complex' ? 'complexes' : 'businesses'}
                </span>
                {checked.size > 0 && (
                  <Button size="xs" onClick={() => addToPlan([...checked])}>
                    Add {checked.size} to {planDate === todayLocal() ? 'today' : prettyDate(planDate)}
                  </Button>
                )}
              </div>
            </div>

            <ul className="flex max-h-[45dvh] flex-col overflow-y-auto rounded-xl border bg-card lg:max-h-[calc(70dvh-9rem)]">
              {visible.length === 0 && data && (
                <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Nothing matches. Try another filter or add a pin.
                </li>
              )}
              {visible.map((p) => (
                <li
                  key={p.id}
                  className={cn('flex items-center gap-3 border-b px-3 py-2 last:border-b-0', p.id === selectedId && 'bg-accent')}
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={checked.has(p.id)}
                    onChange={() => toggleCheck(p.id)}
                    disabled={plannedIds.has(p.id)}
                    aria-label={`Select ${p.name}`}
                  />
                  <button type="button" onClick={() => setSelectedId(p.id)} className="flex min-w-0 flex-1 flex-col text-left">
                    <span className="truncate text-sm font-medium">{p.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {p.kind === 'complex'
                        ? [
                            `${membersOf.get(p.id)?.length ?? 0} businesses`,
                            COMPLEX_TYPES[(p.complexType ?? 'commercial_plaza') as ComplexType],
                            p.confirmed ? 'confirmed' : 'suggested',
                          ].join(' · ')
                        : formatCategory(p.category) || p.address || '-'}
                    </span>
                  </button>
                  {p.kind === 'complex' ? (
                    <span className="text-xs whitespace-nowrap text-muted-foreground">
                      {(membersOf.get(p.id) ?? []).filter((m) => m.status !== 'new').length} visited
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
                      <span className="size-2 rounded-full" style={{ background: STATUS_COLORS[p.status] }} aria-hidden />
                      {plannedIds.has(p.id) ? 'Planned' : STATUS_LABELS[p.status]}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      <AddPinDialog
        point={drop}
        kind={kind}
        zip={zip}
        onClose={() => setDrop(null)}
        onCreated={(p) => {
          mutate((d) => d && { ...d, places: [...d.places, p] }, { revalidate: false })
          setSelectedId(p.id)
        }}
      />
    </div>
  )
}

function Legend() {
  return (
    <ul className="absolute bottom-3 left-3 z-[500] flex flex-wrap gap-x-3 gap-y-1 rounded-lg border bg-card/95 px-3 py-2 text-xs">
      {PLACE_STATUSES.map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: STATUS_COLORS[s] }} aria-hidden />
          {STATUS_LABELS[s]}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full ring-2 ring-foreground ring-offset-1" aria-hidden />
        Planned
      </li>
    </ul>
  )
}

function AddPinDialog({
  point,
  kind,
  zip,
  onClose,
  onCreated,
}: {
  point: { lat: number; lng: number } | null
  kind: 'business' | 'complex'
  zip: string
  onClose: () => void
  onCreated: (p: Place) => void
}) {
  const [saving, setSaving] = useState(false)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!point) return
    const f = new FormData(e.currentTarget)
    setSaving(true)
    try {
      const p = await api<Place>('/api/places', {
        method: 'POST',
        json: { name: f.get('name'), address: f.get('address'), kind: f.get('kind'), zip, lat: point.lat, lng: point.lng },
      })
      toast.success('Pin added.')
      onCreated(p)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add pin.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog open={point !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Add a pin</DialogTitle>
            <DialogDescription>Save a business or shopping complex you want to visit.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pin-name">Name</Label>
            <Input id="pin-name" name="name" required maxLength={160} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pin-address">Address (optional)</Label>
            <Input id="pin-address" name="address" maxLength={240} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pin-kind">Type</Label>
            <select id="pin-kind" name="kind" defaultValue={kind} className="h-8 rounded-lg border bg-card px-2 text-sm">
              <option value="business">Business</option>
              <option value="complex">Shopping or office complex</option>
            </select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Add pin'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
