'use client'

import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { GeoJSON, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { Place } from '@/lib/db/schema'

export const STATUS_COLORS: Record<string, string> = {
  new: '#5d676c',
  visited: '#0f6a4e',
  callback: '#15202b',
  sale: '#e8a200',
  not_interested: '#c2410c',
}

const iconCache = new Map<string, L.DivIcon>()
function pinIcon(p: Place, planned: boolean, selected: boolean) {
  const key = `${p.kind}|${p.status}|${planned}|${selected}`
  let icon = iconCache.get(key)
  if (!icon) {
    icon = L.divIcon({
      className: '',
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      html: `<div class="pin" data-kind="${p.kind}" data-planned="${planned}" data-selected="${selected}" style="background:${STATUS_COLORS[p.status] ?? '#5d676c'}"></div>`,
    })
    iconCache.set(key, icon)
  }
  return icon
}

function FitBounds({ bbox }: { bbox: [number, number, number, number] }) {
  const map = useMap()
  const [a, b, c, d] = bbox
  useEffect(() => {
    map.fitBounds(
      [
        [a, b],
        [c, d],
      ],
      { padding: [24, 24] },
    )
  }, [map, a, b, c, d])
  return null
}

function ClickCatcher({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) })
  return null
}

type Props = {
  places: Place[]
  bbox: [number, number, number, number]
  boundary: Feature<Polygon | MultiPolygon> | null
  plannedIds: Set<string>
  selectedId: string | null
  movable: boolean
  dropMode: boolean
  onSelect: (p: Place) => void
  onMove: (p: Place, lat: number, lng: number) => void
  onDrop: (lat: number, lng: number) => void
}

export default function PlaceMap(props: Props) {
  const { places, bbox, boundary, plannedIds, selectedId, movable, dropMode, onSelect, onMove, onDrop } = props
  const boundaryKey = useMemo(() => JSON.stringify(bbox), [bbox])

  return (
    <MapContainer
      center={[(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2]}
      zoom={14}
      className="size-full"
      style={{ cursor: dropMode ? 'crosshair' : undefined }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds bbox={bbox} />
      {boundary && (
        <GeoJSON
          key={boundaryKey}
          data={boundary}
          style={{ color: '#0f6a4e', weight: 2, fillOpacity: 0.04, dashArray: '6 4' }}
          interactive={false}
        />
      )}
      {dropMode && <ClickCatcher onClick={onDrop} />}
      {places.map((p) => (
        <Marker
          key={`${p.id}-${movable}`}
          position={[p.lat, p.lng]}
          icon={pinIcon(p, plannedIds.has(p.id), p.id === selectedId)}
          draggable={movable}
          eventHandlers={{
            click: () => onSelect(p),
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng()
              onMove(p, ll.lat, ll.lng)
            },
          }}
        >
          <Tooltip direction="top" offset={[0, -8]}>
            {p.name}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  )
}
