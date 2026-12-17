'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { AlertTriangle, ChevronUp, List, LocateFixed, Map as MapIcon, Navigation, Plus, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { api, fetcher } from '@/lib/client'
import { BUSINESS_STATUSES, STATUS_META, formatDistance, haversineMeters, type BusinessStatus } from '@/lib/fieldtrack'
import { navUrls, refreshAll, type BusinessRow, type Profile } from '@/lib/ft-client'
import { cn } from '@/lib/utils'
import { BusinessProfile, StatusBadge } from './business-profile'
import { LogVisitForm } from './log-visit-form'
import type { MapCommand } from './business-map'

const BusinessMap = dynamic(() => import('./business-map'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-muted" aria-label="Loading map" />,
})

type Territory = { id: string; name: string; zips: string[] }

const selectClass =
  'h-11 rounded-md border border-input bg-card px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function MapHome({ isManager, initialView = 'map' }: { isManager: boolean; initialView?: 'map' | 'list' }) {
  const router = useRouter()
  const params = useSearchParams()
  const [scope, setScope] = useState<string>('all')
  const [status, setStatus] = useState<BusinessStatus | ''>('')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'map' | 'list'>(initialView)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panel, setPanel] = useState<'profile' | 'log' | 'add' | null>(null)
  const [command, setCommand] = useState<MapCommand>(null)
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null)
  const [boundaries, setBoundaries] = useState<GeoJSON.Geometry[]>([])

  const { data: terr } = useSWR<{ territories: Territory[] }>('/api/sales-territories', fetcher)
  const territories = terr?.territories ?? []

  const listKey = useMemo(() => {
    const sp = new URLSearchParams()
    if (/^\d{5}$/.test(scope)) sp.set('zip', scope)
    else if (scope !== 'all') sp.set('territory', scope)
    if (status) sp.set('status', status)
    return `/api/businesses?${sp.toString()}`
  }, [scope, status])
  const { data, isLoading } = useSWR<{ businesses: BusinessRow[] }>(listKey, fetcher, { keepPreviousData: true, refreshInterval: 60_000 })
  const all = data?.businesses ?? []

  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = q
      ? all.filter((b) => [b.name, b.address, b.city, b.zip, b.category].some((v) => v?.toLowerCase().includes(q)))
      : all
    if (!me) return list
    return [...list].sort((a, b) => haversineMeters(me, a) - haversineMeters(me, b))
  }, [all, q, me])

  const selected = all.find((b) => b.id === selectedId) ?? null
  const zips = useMemo(() => [...new Set(all.map((b) => b.zip).filter(Boolean) as string[])].sort(), [all])

  // "Add Visit" from the bottom nav: open the log form for the selected business, or the nearest one.
  useEffect(() => {
    if (params.get('log') !== '1') return
    router.replace('/app', { scroll: false })
    if (selectedId) setPanel('log')
    else {
      setView('list')
      toast('Pick the business you are visiting', { description: 'Tap a pin or a row, then Log visit.' })
    }
  }, [params, router, selectedId])

  function changeScope(value: string) {
    setScope(value)
    setSelectedId(null)
    const zipsToDraw = /^\d{5}$/.test(value) ? [value] : territories.find((t) => t.id === value)?.zips ?? []
    setBoundaries([])
    Promise.all(
      zipsToDraw.slice(0, 12).map((z) =>
        api<{ boundary: GeoJSON.Geometry | null }>(`/api/zips/${z}`)
          .then((r) => r.boundary)
          .catch(() => null),
      ),
    ).then((shapes) => setBoundaries(shapes.filter(Boolean) as GeoJSON.Geometry[]))
    // Fit once on the new territory after its businesses load. Selecting a pin never refits.
    setFitPending(true)
  }
  const [fitPending, setFitPending] = useState(false)
  useEffect(() => {
    if (!fitPending || isLoading || !data) return
    setFitPending(false)
    if (all.length) setCommand({ type: 'fit', points: all.map((b) => [b.lat, b.lng]), seq: Date.now() })
  }, [fitPending, isLoading, data, all])

  function nearMe() {
    if (!navigator.geolocation) {
      toast.error('Location is not available on this device')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setMe(loc)
        setCommand({ type: 'goto', center: [loc.lat, loc.lng], zoom: 16, seq: Date.now() })
      },
      () => toast.error('Location permission was denied. Enable it in Settings to use Near Me.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  function selectFromList(id: string) {
    const b = all.find((x) => x.id === id)
    setSelectedId(id)
    if (b) setCommand({ type: 'goto', center: [b.lat, b.lng], seq: Date.now() })
    setView('map')
  }

  return (
    <div className="relative flex flex-1 flex-col">
      <div className="z-[500] flex flex-col gap-2 border-b bg-background px-3 py-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, street, city, or ZIP"
              aria-label="Search businesses"
              className="h-11 pl-9 text-base"
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            onClick={() => setView((v) => (v === 'map' ? 'list' : 'map'))}
            aria-label={view === 'map' ? 'Show list' : 'Show map'}
          >
            {view === 'map' ? <List aria-hidden /> : <MapIcon aria-hidden />}
          </Button>
        </div>
        <div className="flex gap-2">
          <select aria-label="Territory or ZIP" className={cn(selectClass, 'min-w-0 flex-1')} value={scope} onChange={(e) => changeScope(e.target.value)}>
            <option value="all">All areas</option>
            {territories.length ? (
              <optgroup label="Territories">
                {territories.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </optgroup>
            ) : null}
            <optgroup label="ZIP codes">
              {[...new Set([...zips, ...territories.flatMap((t) => t.zips)])].sort().map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
            </optgroup>
          </select>
          <select aria-label="Status filter" className={cn(selectClass, 'min-w-0 flex-1')} value={status} onChange={(e) => setStatus(e.target.value as BusinessStatus | '')}>
            <option value="">All statuses</option>
            {BUSINESS_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_META[s].short}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="relative flex-1">
        <div className={cn('absolute inset-0', view === 'list' && 'invisible')} aria-hidden={view === 'list'}>
          <BusinessMap
            businesses={shown}
            selectedId={selectedId}
            onSelect={(id) => setSelectedId(id)}
            boundaries={boundaries}
            command={command}
            me={me}
          />
          <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2">
            <Button size="icon" variant="secondary" className="size-12 rounded-full shadow-md" onClick={nearMe} aria-label="Near me">
              <LocateFixed aria-hidden />
            </Button>
            <Button size="icon" className="size-12 rounded-full shadow-md" onClick={() => setPanel('add')} aria-label="Add business">
              <Plus aria-hidden />
            </Button>
          </div>
          <Legend count={shown.length} loading={isLoading} />
        </div>

        {view === 'list' ? (
          <ul className="absolute inset-0 divide-y overflow-y-auto pb-40">
            {shown.length === 0 ? (
              <li className="p-6 text-center text-sm text-muted-foreground">{isLoading ? 'Loading businesses...' : 'No businesses match.'}</li>
            ) : null}
            {shown.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => selectFromList(b.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
                  <span aria-hidden className="size-4 shrink-0 rounded-full border border-foreground/40" style={{ background: STATUS_META[b.status].color }} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{b.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {[b.address, b.zip].filter(Boolean).join(' · ')} · {STATUS_META[b.status].short}
                    </span>
                  </span>
                  {me ? <span className="text-xs text-muted-foreground">{formatDistance(haversineMeters(me, b))}</span> : null}
                  {b.doNotReturn ? <AlertTriangle className="size-4 text-destructive" aria-label="Do not return" /> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {selected && view === 'map' ? (
          <SelectedCard
            business={selected}
            me={me}
            onClose={() => setSelectedId(null)}
            onOpen={() => setPanel('profile')}
            onLog={() => setPanel('log')}
          />
        ) : null}
      </div>

      <Sheet open={panel !== null} onOpenChange={(o) => !o && setPanel(null)}>
        <SheetContent side="bottom" className="z-[1200] max-h-[88dvh] gap-0 overflow-y-auto rounded-t-2xl px-4 pt-2">
          <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-muted" />
          {panel === 'add' ? (
            <AddBusiness
              onCancel={() => setPanel(null)}
              onAdded={(id) => {
                refreshAll()
                setSelectedId(id)
                setPanel('profile')
              }}
              me={me}
            />
          ) : selected ? (
            <>
              <SheetHeader className="px-0">
                <SheetTitle className="text-xl text-balance">{selected.name}</SheetTitle>
                <SheetDescription>{panel === 'log' ? 'Log this visit' : selected.category ?? 'Business profile'}</SheetDescription>
              </SheetHeader>
              {panel === 'log' ? (
                <LogVisitPanel business={selected} onDone={() => setPanel(null)} onCancel={() => setPanel('profile')} />
              ) : (
                <BusinessProfile id={selected.id} isManager={isManager} onLogVisit={() => setPanel('log')} />
              )}
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function LogVisitPanel({ business, onDone, onCancel }: { business: BusinessRow; onDone: () => void; onCancel: () => void }) {
  const { data } = useSWR<Profile>(`/api/businesses/${business.id}`, fetcher)
  return (
    <LogVisitForm
      business={{ id: business.id, name: business.name, doNotReturn: business.doNotReturn, managerName: data?.business.managerName }}
      knownPeople={data?.people ?? []}
      onDone={onDone}
      onCancel={onCancel}
    />
  )
}

function Legend({ count, loading }: { count: number; loading: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="absolute top-3 left-3 z-[500] flex flex-col gap-2 rounded-lg border bg-card/95 p-2 text-xs shadow-md">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-8 items-center gap-1 font-semibold">
        {loading ? 'Loading...' : `${count} businesses`}
        <ChevronUp className={cn('size-3.5 transition-transform', !open && 'rotate-180')} aria-hidden />
      </button>
      {open ? (
        <ul className="flex flex-col gap-1">
          {BUSINESS_STATUSES.map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-full border border-foreground/40" style={{ background: STATUS_META[s].color }} />
              {STATUS_META[s].label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function SelectedCard({
  business,
  me,
  onClose,
  onOpen,
  onLog,
}: {
  business: BusinessRow
  me: { lat: number; lng: number } | null
  onClose: () => void
  onOpen: () => void
  onLog: () => void
}) {
  const nav = navUrls(business)
  return (
    <div className="absolute inset-x-2 bottom-20 z-[600] flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-xl">
      <div className="flex items-start gap-2">
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
          <span className="truncate text-base font-semibold">{business.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {[business.address, business.zip].filter(Boolean).join(' · ')}
            {me ? ` · ${formatDistance(haversineMeters(me, business))}` : ''}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={business.status} />
            <span className="text-xs text-muted-foreground">{business.visitCount} visits</span>
          </span>
        </button>
        <Button variant="ghost" size="icon" className="size-11" onClick={onClose} aria-label="Close business card">
          <X aria-hidden />
        </Button>
      </div>
      {business.doNotReturn ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
          <AlertTriangle className="size-4" aria-hidden /> Do Not Return
        </p>
      ) : null}
      <div className="grid grid-cols-3 gap-2">
        <Button className="h-12" onClick={onLog}>Log visit</Button>
        <Button variant="outline" className="h-12" onClick={onOpen}>Profile</Button>
        <Button variant="outline" className="h-12" render={<a href={nav.apple} target="_blank" rel="noreferrer" />}>
          <Navigation aria-hidden /> Go
        </Button>
      </div>
    </div>
  )
}

function AddBusiness({
  onCancel,
  onAdded,
  me,
}: {
  onCancel: () => void
  onAdded: (id: string) => void
  me: { lat: number; lng: number } | null
}) {
  const [form, setForm] = useState({ name: '', address: '', city: '', zip: '', category: '', phone: '' })
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (form.name.trim().length < 2) return toast.error('Enter the business name')
    if (form.zip && !/^\d{5}$/.test(form.zip)) return toast.error('ZIP must be 5 digits')
    setSaving(true)
    try {
      const { getMapCenter } = await import('./business-map')
      const [lat, lng] = me ? [me.lat, me.lng] : getMapCenter()
      const res = await api<{ id: string; duplicate: boolean }>('/api/businesses', {
        method: 'POST',
        json: Object.fromEntries(Object.entries({ ...form, lat, lng }).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])),
      })
      toast[res.duplicate ? 'info' : 'success'](res.duplicate ? 'Already tracked. Opening the existing record.' : 'Business added')
      onAdded(res.id)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 pb-6">
      <SheetHeader className="px-0">
        <SheetTitle className="text-xl">Add a business</SheetTitle>
        <SheetDescription>
          Pinned at {me ? 'your location' : 'the center of the map'}. Pan the map first to place it elsewhere.
        </SheetDescription>
      </SheetHeader>
      <Button variant="secondary" className="h-11" render={<Link href="/app/search" />}>
        <Search aria-hidden /> Find it with place search instead
      </Button>
      {(
        [
          ['name', 'Business name', 'text'],
          ['address', 'Street address', 'text'],
          ['city', 'City', 'text'],
          ['zip', 'ZIP code', 'numeric'],
          ['category', 'Type of business', 'text'],
          ['phone', 'Phone', 'tel'],
        ] as const
      ).map(([key, label, mode]) => (
        <Input
          key={key}
          aria-label={label}
          placeholder={label}
          inputMode={mode === 'text' ? undefined : mode}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          className="h-11 text-base"
          required={key === 'name'}
        />
      ))}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="h-12 flex-1" onClick={onCancel}>Cancel</Button>
        <Button type="submit" className="h-12 flex-[2]" disabled={saving}>{saving ? 'Saving...' : 'Add business'}</Button>
      </div>
    </form>
  )
}
