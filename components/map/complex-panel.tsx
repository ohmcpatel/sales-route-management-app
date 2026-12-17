'use client'

import { CalendarPlus, Check, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { COMPLEX_TYPES, type ComplexType } from '@/lib/complex-labels'
import type { Place } from '@/lib/db/schema'
import { formatCategory, STATUS_LABELS } from '@/lib/stats'
import { STATUS_COLORS } from './status-colors'

const EVIDENCE_LABELS: Record<string, string> = {
  mapped_property: 'Inside a mapped commercial property',
  shared_building: 'Businesses share one building',
  shared_address: 'Same street address, different suites',
  proximity: 'Clustered storefronts close together',
}

export type PlacePatch = Partial<Pick<Place, 'status' | 'lat' | 'lng' | 'name' | 'complexId' | 'confirmed' | 'complexType'>>

export function ComplexPanel({
  complex,
  members,
  plannedIds,
  onUpdate,
  onSelect,
  onPlan,
}: {
  complex: Place
  members: Place[]
  plannedIds: Set<string>
  onUpdate: (p: Place, patch: PlacePatch) => void
  onSelect: (id: string) => void
  onPlan: (ids: string[]) => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(complex.name)
  const unplanned = members.filter((m) => !plannedIds.has(m.id)).map((m) => m.id)
  const visited = members.filter((m) => m.status !== 'new').length

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-1">
        {editing ? (
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) onUpdate(complex, { name: name.trim() })
              setEditing(false)
            }}
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Complex name" maxLength={160} autoFocus />
            <Button size="icon-sm" type="submit" aria-label="Save name">
              <Check />
            </Button>
            <Button size="icon-sm" type="button" variant="outline" aria-label="Cancel" onClick={() => setEditing(false)}>
              <X />
            </Button>
          </form>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-balance">{complex.name}</p>
            <Button size="icon-xs" variant="ghost" aria-label="Rename complex" onClick={() => { setName(complex.name); setEditing(true) }}>
              <Pencil />
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {[complex.address, `${visited} of ${members.length} visited`].filter(Boolean).join(' · ')}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={complex.complexType ?? 'commercial_plaza'}
          onChange={(e) => onUpdate(complex, { complexType: e.target.value as ComplexType })}
          aria-label="Complex type"
          className="h-7 rounded-lg border bg-card px-2 text-xs"
        >
          {Object.entries(COMPLEX_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {complex.confirmed ? (
          <span className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">
            <Check className="size-3" aria-hidden /> Confirmed
          </span>
        ) : (
          <span className="rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground">Suggested</span>
        )}
      </div>

      {!complex.confirmed && complex.complexEvidence && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Grouped because: {EVIDENCE_LABELS[complex.complexEvidence] ?? complex.complexEvidence}.
          {!complex.officialName && ' Name was generated from its address or anchor business.'}
        </p>
      )}

      <div className="flex gap-2">
        {!complex.confirmed && (
          <Button size="sm" className="flex-1" onClick={() => onUpdate(complex, { confirmed: true })}>
            <Check /> Confirm grouping
          </Button>
        )}
        <Button size="sm" variant="outline" className="flex-1" disabled={unplanned.length === 0} onClick={() => onPlan(unplanned)}>
          <CalendarPlus /> {unplanned.length ? `Plan ${unplanned.length} stops` : 'All planned'}
        </Button>
      </div>

      <ul className="flex max-h-64 flex-col overflow-y-auto rounded-lg border" aria-label={`Businesses in ${complex.name}`}>
        {members.length === 0 && (
          <li className="px-3 py-4 text-center text-xs text-muted-foreground">
            No businesses yet. Open a business and move it here.
          </li>
        )}
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2 border-b last:border-b-0">
            <button type="button" onClick={() => onSelect(m.id)} className="flex min-w-0 flex-1 flex-col px-3 py-1.5 text-left hover:bg-muted">
              <span className="truncate text-sm">{m.name}</span>
              <span className="truncate text-xs text-muted-foreground">{formatCategory(m.category) || m.address || '-'}</span>
            </button>
            <span className="flex items-center gap-1.5 pr-1 text-xs whitespace-nowrap text-muted-foreground">
              <span className="size-2 rounded-full" style={{ background: STATUS_COLORS[m.status] }} aria-hidden />
              {plannedIds.has(m.id) ? 'Planned' : STATUS_LABELS[m.status]}
            </span>
            <Button size="icon-xs" variant="ghost" aria-label={`Remove ${m.name} from complex`} onClick={() => onUpdate(m, { complexId: null })}>
              <X />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ComplexMembership({
  place,
  complexes,
  onUpdate,
  onOpenComplex,
}: {
  place: Place
  complexes: Place[]
  onUpdate: (p: Place, patch: PlacePatch) => void
  onOpenComplex: (id: string) => void
}) {
  const current = complexes.find((c) => c.id === place.complexId)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="membership" className="text-xs text-muted-foreground">
        Complex{' '}
        {current && (
          <button type="button" className="underline" onClick={() => onOpenComplex(current.id)}>
            (open)
          </button>
        )}
      </label>
      <select
        id="membership"
        value={place.complexId ?? ''}
        onChange={(e) => onUpdate(place, { complexId: e.target.value || null })}
        className="h-8 rounded-lg border bg-card px-2 text-sm"
      >
        <option value="">Not in a complex</option>
        {complexes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  )
}
