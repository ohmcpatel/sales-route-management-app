'use client'

import 'leaflet/dist/leaflet.css'
import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import { CircleMarker, GeoJSON, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { StopRow } from '@/lib/client'

const COLORS = {
  pending: '#e2493b',
  completed: '#2fa36b',
  skipped: '#8a93a6',
  disqualified: '#c3c8d3',
  unscored: '#4a6cf7',
  selected: '#2547d0',
}

function FitBounds({ boundary, stops }: { boundary: GeoJSON.Geometry | null; stops: StopRow[] }) {
  const map = useMap()
  useEffect(() => {
    let bounds: L.LatLngBounds | null = null
    if (boundary) bounds = L.geoJSON(boundary as GeoJSON.GeoJsonObject).getBounds()
    else if (stops.length) bounds = L.latLngBounds(stops.map((s) => [s.lat, s.lng]))
    if (bounds?.isValid()) map.fitBounds(bounds, { padding: [24, 24] })
    // Only refit when the territory changes, not on every status update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boundary, map])
  return null
}

function FocusSelected({ stop }: { stop: StopRow | null }) {
  const map = useMap()
  useEffect(() => {
    if (stop) map.flyTo([stop.lat, stop.lng], Math.max(map.getZoom(), 16), { duration: 0.6 })
  }, [stop, map])
  return null
}

export default function TerritoryMap({
  boundary,
  stops,
  selectedId,
  onSelect,
  showDisqualified,
}: {
  boundary: GeoJSON.Geometry | null
  stops: StopRow[]
  selectedId: string | null
  onSelect: (id: string) => void
  showDisqualified: boolean
}) {
  const visible = useMemo(
    () => stops.filter((s) => showDisqualified || s.status !== 'disqualified'),
    [stops, showDisqualified],
  )
  const routeLine = useMemo(
    () =>
      stops
        .filter((s) => s.status === 'pending')
        .sort((a, b) => a.routeOrder - b.routeOrder)
        .map((s) => [s.lat, s.lng] as [number, number]),
    [stops],
  )
  const selected = stops.find((s) => s.id === selectedId) ?? null
  const center: [number, number] = stops[0] ? [stops[0].lat, stops[0].lng] : [39.5, -98.35]

  return (
    <MapContainer center={center} zoom={13} className="size-full" zoomControl={false} attributionControl>
      <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
      />
      {boundary && (
        <GeoJSON
          key={JSON.stringify(boundary).length}
          data={boundary as GeoJSON.GeoJsonObject}
          style={{ color: '#2547d0', weight: 2, fillColor: '#2547d0', fillOpacity: 0.05, dashArray: '6 4' }}
        />
      )}
      {routeLine.length > 1 && (
        <Polyline positions={routeLine} pathOptions={{ color: '#e2493b', weight: 1.5, opacity: 0.35, dashArray: '2 6' }} />
      )}
      {visible.map((s) => {
        const isSelected = s.id === selectedId
        const color = isSelected ? COLORS.selected : COLORS[s.status]
        return (
          <CircleMarker
            key={s.id}
            center={[s.lat, s.lng]}
            radius={isSelected ? 10 : s.status === 'disqualified' ? 4 : 7}
            pathOptions={{
              color: '#ffffff',
              weight: isSelected ? 3 : 1.5,
              fillColor: color,
              fillOpacity: s.status === 'disqualified' ? 0.6 : 0.95,
            }}
            eventHandlers={{ click: () => onSelect(s.id) }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              {s.status === 'pending' ? `#${s.routeOrder} ` : ''}
              {s.name}
            </Tooltip>
          </CircleMarker>
        )
      })}
      <FitBounds boundary={boundary} stops={stops} />
      <FocusSelected stop={selected} />
    </MapContainer>
  )
}
