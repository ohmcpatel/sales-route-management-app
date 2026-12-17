import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { point } from '@turf/helpers'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import { isProspectCategory } from './stats'

const UA = 'FieldRoute/1.0 (B2B field sales routing)'

export type ZipArea = {
  zip: string
  boundary: Feature<Polygon | MultiPolygon> | null
  bbox: [number, number, number, number]
  center: [number, number]
  source: 'census-zcta' | 'nominatim-bbox'
}

function bboxOf(geom: Polygon | MultiPolygon): [number, number, number, number] {
  let minLat = 90
  let minLng = 180
  let maxLat = -90
  let maxLng = -180
  const rings = geom.type === 'Polygon' ? geom.coordinates : geom.coordinates.flat()
  for (const ring of rings) {
    for (const [lng, lat] of ring) {
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
      if (lng < minLng) minLng = lng
      if (lng > maxLng) maxLng = lng
    }
  }
  return [minLat, minLng, maxLat, maxLng]
}

export async function resolveZip(zip: string): Promise<ZipArea> {
  const tigerUrl =
    'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/PUMA_TAD_TAZ_UGA_ZCTA/MapServer/1/query' +
    `?where=${encodeURIComponent(`ZCTA5='${zip}'`)}&outFields=ZCTA5&outSR=4326&f=geojson&geometryPrecision=5`

  try {
    const res = await fetch(tigerUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) })
    if (res.ok) {
      const data = await res.json()
      const feature = data?.features?.[0] as Feature<Polygon | MultiPolygon> | undefined
      if (feature?.geometry) {
        const bbox = bboxOf(feature.geometry)
        return {
          zip,
          boundary: { type: 'Feature', properties: {}, geometry: feature.geometry },
          bbox,
          center: [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2],
          source: 'census-zcta',
        }
      }
    }
  } catch (err) {
    console.error('[fieldroute] census lookup failed', err)
  }

  const nomUrl = `https://nominatim.openstreetmap.org/search?postalcode=${zip}&country=us&format=jsonv2&limit=1`
  const res = await fetch(nomUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) })
  const results = res.ok ? await res.json() : []
  const hit = results?.[0]
  if (!hit) throw new Error(`Could not find zip code ${zip}`)
  const lat = Number(hit.lat)
  const lng = Number(hit.lon)
  const d = 0.025
  return {
    zip,
    boundary: null,
    bbox: [lat - d, lng - d, lat + d, lng + d],
    center: [lat, lng],
    source: 'nominatim-bbox',
  }
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]

async function overpass(query: string) {
  let lastError: unknown
  for (let round = 0; round < 2; round++) {
    for (const url of OVERPASS_MIRRORS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(45_000),
        })
        const text = await res.text()
        if (!res.ok || !text.trim().startsWith('{')) throw new Error(`${url} ${res.status}`)
        return JSON.parse(text) as { elements: OsmElement[] }
      } catch (err) {
        lastError = err
      }
    }
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error(`Business lookup is busy right now, please retry. (${String(lastError)})`)
}

type OsmElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

export type DiscoveredBusiness = {
  osmId: string
  name: string
  category: string
  address: string | null
  phone: string | null
  website: string | null
  lat: number
  lng: number
}

const SKIP_AMENITY =
  /^(parking|parking_entrance|parking_space|bench|waste_basket|bicycle_parking|atm|vending_machine|toilets|drinking_water|post_box|charging_station|telephone|shelter|fountain|recycling|grave_yard|place_of_worship|school|kindergarten|police|fire_station|townhall|courthouse|post_office|bank|bus_station|motorcycle_parking|clock|hunting_stand|waste_disposal|loading_dock|letter_box|compressed_air|water_point|bbq|picnic_table|social_facility|prison|ranger_station|public_bookcase)$/

function categoryOf(tags: Record<string, string>) {
  const keys = ['shop', 'amenity', 'craft', 'office', 'healthcare', 'tourism', 'leisure', 'industrial']
  for (const k of keys) {
    if (tags[k]) return `${k}=${tags[k]}`
  }
  return 'business'
}

function addressOf(tags: Record<string, string>) {
  const line = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ')
  const city = tags['addr:city']
  const parts = [line, city].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

/**
 * `selectors` are Overpass filter strings like `["amenity"="fuel"]`. When provided, only
 * those businesses are fetched, which is much faster than pulling the whole zip.
 */
export async function discoverBusinesses(area: ZipArea, selectors?: string[]): Promise<DiscoveredBusiness[]> {
  const [s, w, n, e] = area.bbox
  const b = `${s},${w},${n},${e}`
  const defaults = [
    '["shop"]["name"]',
    '["amenity"]["name"]',
    '["craft"]["name"]',
    '["office"]["name"]',
    '["healthcare"]["name"]',
    '["tourism"~"hotel|motel|guest_house"]["name"]',
    '["leisure"~"fitness_centre|sports_centre|bowling_alley|water_park"]["name"]',
  ]
  const lines = (selectors?.length ? selectors : defaults).map((sel) => `  nwr${sel}(${b});`).join('\n')
  const query = `[out:json][timeout:60];
(
${lines}
);
out center tags 2500;`

  const data = await overpass(query)
  const seen = new Set<string>()
  const out: DiscoveredBusiness[] = []

  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {}
    const lat = el.lat ?? el.center?.lat
    const lng = el.lon ?? el.center?.lon
    if (lat == null || lng == null || !tags.name) continue
    if (tags.amenity && SKIP_AMENITY.test(tags.amenity)) continue
    if (tags.disused || tags['disused:shop'] || tags.abandoned) continue
    if (tags.shop === 'vacant') continue
    if (!isProspectCategory(categoryOf(tags))) continue

    if (area.boundary && !booleanPointInPolygon(point([lng, lat]), area.boundary)) continue

    const dedupeKey = `${tags.name.toLowerCase()}|${lat.toFixed(4)}|${lng.toFixed(4)}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    out.push({
      osmId: `${el.type}/${el.id}`,
      name: tags.brand && !tags.name.includes(tags.brand) ? `${tags.name}` : tags.name,
      category: categoryOf(tags),
      address: addressOf(tags),
      phone: tags.phone ?? tags['contact:phone'] ?? null,
      website: tags.website ?? tags['contact:website'] ?? null,
      lat,
      lng,
    })
  }

  return out.slice(0, 1500)
}

/**
 * Orders stops the way reps sweep a zip: start at the top-left, work left to right
 * across a horizontal band, then drop to the next band and go left to right again.
 */
export function sweepOrder<T extends { lat: number; lng: number }>(items: T[], bandMeters = 450): T[] {
  if (items.length === 0) return items
  const bandDeg = bandMeters / 111_000
  const maxLat = Math.max(...items.map((i) => i.lat))
  return [...items].sort((a, b) => {
    const bandA = Math.floor((maxLat - a.lat) / bandDeg)
    const bandB = Math.floor((maxLat - b.lat) / bandDeg)
    if (bandA !== bandB) return bandA - bandB
    return a.lng - b.lng
  })
}
