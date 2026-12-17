'use client'

import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { STATUS_META } from '@/lib/fieldtrack'
import type { BusinessRow } from '@/lib/ft-client'

type View = { center: [number, number]; zoom: number }

// Module-level so the map reopens exactly where the rep left it, even after navigating away.
let savedView: View | null = null
const DEFAULT_VIEW: View = { center: [27.9, -82.36], zoom: 11 }

export function getMapCenter() {
  return (savedView ?? DEFAULT_VIEW).center
}

function ViewKeeper() {
  useMapEvents({
    moveend(e) {
      const m = e.target as L.Map
      const c = m.getCenter()
      savedView = { center: [c.lat, c.lng], zoom: m.getZoom() }
    },
  })
  return null
}

export type MapCommand =
  | { type: 'fit'; points: [number, number][]; seq: number }
  | { type: 'goto'; center: [number, number]; zoom?: number; seq: number }
  | null

function Commander({ command }: { command: MapCommand }) {
  const map = useMap()
  const last = useRef(0)
  useEffect(() => {
    if (!command || command.seq === last.current) return
    last.current = command.seq
    if (command.type === 'fit' && command.points.length) {
      const bounds = L.latLngBounds(command.points)
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 })
    } else if (command.type === 'goto') {
      map.setView(command.center, command.zoom ?? Math.max(map.getZoom(), 16))
    }
  }, [command, map])
  return null
}

function pinStyle(b: BusinessRow, selected: boolean) {
  const color = STATUS_META[b.status]?.color ?? '#ffffff'
  const notVisited = b.status === 'not_visited'
  return {
    radius: selected ? 13 : 8,
    color: selected ? '#facc15' : notVisited ? '#1e293b' : '#0b1220',
    weight: selected ? 4 : 2,
    fillColor: color,
    fillOpacity: 1,
  }
}

export default function BusinessMap({
  businesses,
  selectedId,
  onSelect,
  boundaries,
  command,
  me,
}: {
  businesses: BusinessRow[]
  selectedId: string | null
  onSelect: (id: string) => void
  boundaries: GeoJSON.Geometry[]
  command: MapCommand
  me: { lat: number; lng: number } | null
}) {
  const view = savedView ?? DEFAULT_VIEW
  const selected = businesses.find((b) => b.id === selectedId) ?? null
  const others = selected ? businesses.filter((b) => b.id !== selected.id) : businesses

  return (
    <MapContainer center={view.center} zoom={view.zoom} zoomControl={false} preferCanvas className="size-full" attributionControl>
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      <ViewKeeper />
      <Commander command={command} />
      {boundaries.map((g, i) => (
        <GeoJSON
          key={i}
          data={g as GeoJSON.GeoJsonObject}
          style={{ color: '#2563eb', weight: 2, fillOpacity: 0.04, dashArray: '6 4' }}
          interactive={false}
        />
      ))}
      {others.map((b) => (
        <CircleMarker
          key={b.id}
          center={[b.lat, b.lng]}
          pathOptions={pinStyle(b, false)}
          eventHandlers={{
            click: (e) => {
              L.DomEvent.stopPropagation(e)
              onSelect(b.id)
            },
          }}
        >
          {b.doNotReturn ? <Tooltip direction="top">Do Not Return: {b.name}</Tooltip> : null}
        </CircleMarker>
      ))}
      {selected ? (
        <CircleMarker
          key={`sel-${selected.id}`}
          center={[selected.lat, selected.lng]}
          pathOptions={pinStyle(selected, true)}
          eventHandlers={{ click: (e) => L.DomEvent.stopPropagation(e) }}
        >
          <Tooltip permanent direction="top" offset={[0, -12]} className="font-semibold">
            {selected.name}
          </Tooltip>
        </CircleMarker>
      ) : null}
      {me ? (
        <CircleMarker
          center={[me.lat, me.lng]}
          radius={7}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}
          interactive={false}
        />
      ) : null}
    </MapContainer>
  )
}
