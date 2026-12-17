import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { point } from '@turf/helpers'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { PropertyOutline } from './complexes'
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

async function overpass(query: string, startMirror = 0, deadline = Date.now() + 90_000) {
  let lastError: unknown
  for (let attempt = 0; attempt < OVERPASS_MIRRORS.length + 1; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining < 5_000) break
    const url = OVERPASS_MIRRORS[(startMirror + attempt) % OVERPASS_MIRRORS.length]
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(Math.min(55_000, remaining)),
      })
      const text = await res.text()
      if (!res.ok || !text.trim().startsWith('{')) throw new Error(`${new URL(url).host} HTTP ${res.status}`)
      const data = JSON.parse(text) as { elements: OsmElement[]; remark?: string }
      if (data.remark && /runtime error|timed out|out of memory/i.test(data.remark)) {
        throw new Error(`${new URL(url).host}: ${data.remark}`)
      }
      return data
    } catch (err) {
      lastError = err
      await new Promise((r) => setTimeout(r, 800))
    }
  }
  throw new Error(String(lastError ?? 'Overpass request ran out of time'))
}

type LatLon = { lat: number; lon: number }

type OsmElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: LatLon
  geometry?: LatLon[]
  members?: { type: string; role: string; geometry?: LatLon[] }[]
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
  tags: Record<string, string>
}

export type DiscoveryStats = {
  source: string
  boundarySource: ZipArea['source']
  tiles: number
  tilesFailed: number
  failedTileErrors: string[]
  rawElements: number
  duplicatesRemoved: number
  outsideBoundary: number
  excludedNonProspect: number
  businesses: number
  outlines: number
  complete: boolean
}

const BUSINESS_SELECTORS = [
  '["shop"]["name"]',
  '["amenity"]["name"]',
  '["craft"]["name"]',
  '["office"]["name"]',
  '["healthcare"]["name"]',
  '["tourism"~"^(hotel|motel|guest_house)$"]["name"]',
  '["leisure"~"^(fitness_centre|sports_centre|bowling_alley|water_park|dance|escape_game|trampoline_park)$"]["name"]',
]

const OUTLINE_SELECTORS = [
  'way["landuse"~"^(retail|commercial)$"]',
  'relation["landuse"~"^(retail|commercial)$"]',
  'way["shop"="mall"]',
  'relation["shop"="mall"]',
  'way["amenity"="marketplace"]',
  'way["building"~"^(retail|commercial|office|mall)$"]',
]

/** Splits a bbox into roughly square tiles about `cellDeg` on a side. */
export function gridTiles(bbox: [number, number, number, number], cellDeg = 0.08) {
  const [s, w, n, e] = bbox
  const rows = Math.max(1, Math.ceil((n - s) / cellDeg))
  const cols = Math.max(1, Math.ceil((e - w) / cellDeg))
  const dLat = (n - s) / rows
  const dLng = (e - w) / cols
  const tiles: [number, number, number, number][] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tiles.push([s + r * dLat, w + c * dLng, s + (r + 1) * dLat, w + (c + 1) * dLng])
    }
  }
  return tiles
}

function tileQuery([s, w, n, e]: [number, number, number, number]) {
  const b = `${s},${w},${n},${e}`
  const biz = BUSINESS_SELECTORS.map((sel) => `  nwr${sel}(${b});`).join('\n')
  const outl = OUTLINE_SELECTORS.map((sel) => `  ${sel}(${b});`).join('\n')
  return `[out:json][timeout:50][maxsize:268435456];
(
${biz}
)->.biz;
.biz out center tags;
(
${outl}
)->.outl;
.outl out geom tags;`
}

function ringFrom(points: LatLon[]) {
  const ring = points.map((p) => [p.lon, p.lat])
  if (ring.length < 3) return null
  const [fx, fy] = ring[0]
  const [lx, ly] = ring[ring.length - 1]
  if (fx !== lx || fy !== ly) ring.push([fx, fy])
  return ring.length >= 4 ? ring : null
}

function ringAreaM2(ring: number[][]) {
  const lat0 = ring[0][1] * (Math.PI / 180)
  let sum = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const x1 = ring[i][0] * 111_320 * Math.cos(lat0)
    const y1 = ring[i][1] * 111_320
    const x2 = ring[i + 1][0] * 111_320 * Math.cos(lat0)
    const y2 = ring[i + 1][1] * 111_320
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

function outlineFrom(el: OsmElement): PropertyOutline | null {
  const rings: number[][][] = []
  if (el.type === 'way' && el.geometry) {
    const ring = ringFrom(el.geometry)
    if (ring) rings.push(ring)
  } else if (el.type === 'relation' && el.members) {
    for (const m of el.members) {
      if (m.type !== 'way' || m.role === 'inner' || !m.geometry) continue
      const ring = ringFrom(m.geometry)
      if (ring) rings.push(ring)
    }
  }
  if (rings.length === 0) return null
  const geometry: Polygon | MultiPolygon =
    rings.length === 1 ? { type: 'Polygon', coordinates: [rings[0]] } : { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) }
  const areaM2 = rings.reduce((s, r) => s + ringAreaM2(r), 0)
  const main = rings.sort((a, b) => ringAreaM2(b) - ringAreaM2(a))[0]
  const lat = main.reduce((s, p) => s + p[1], 0) / main.length
  const lng = main.reduce((s, p) => s + p[0], 0) / main.length
  return { osmId: `${el.type}/${el.id}`, tags: el.tags ?? {}, geometry, areaM2, centroid: [lat, lng] }
}

function normName(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * OpenStreetMap often maps one business twice: a point for the storefront and an
 * outline for its building, or a store plus its in-store pharmacy or fuel kiosk.
 * Treat same-name (or name-prefixed) records within 80 m as one establishment,
 * keeping the record with an address.
 */
function mergeSameBusiness(list: DiscoveredBusiness[]) {
  const kept: DiscoveredBusiness[] = []
  const ordered = [...list].sort((a, b) => Number(Boolean(b.address)) - Number(Boolean(a.address)))
  for (const b of ordered) {
    const nb = normName(b.name)
    const dup = kept.some((k) => {
      const nk = normName(k.name)
      if (!(nk === nb || nk.startsWith(`${nb} `) || nb.startsWith(`${nk} `))) return false
      const dy = (k.lat - b.lat) * 111_320
      const dx = (k.lng - b.lng) * 111_320 * Math.cos((k.lat * Math.PI) / 180)
      return Math.hypot(dx, dy) <= 80
    })
    if (!dup) kept.push(b)
  }
  return kept
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>) {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const i = next++
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i], i) }
      } catch (reason) {
        results[i] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/**
 * Searches every grid tile covering the zip code's census boundary, merges results,
 * removes duplicates across tile edges, and clips to the true boundary. Overpass has
 * no pagination, so each tile returns its full result set; tiling keeps each request
 * small enough to finish within the server's time and memory limits.
 */
export async function discoverZip(area: ZipArea) {
  const tiles = gridTiles(area.bbox)
  const deadline = Date.now() + 200_000
  const firstPass = await mapLimit(tiles, 2, (tile, i) => overpass(tileQuery(tile), i, deadline))

  // A busy server often rejects a full tile but accepts smaller pieces of it, so a
  // failed tile is retried as four quarters. It only counts as missing if a quarter fails.
  const results: PromiseSettledResult<{ elements: OsmElement[] }>[] = []
  for (let i = 0; i < firstPass.length; i++) {
    const r = firstPass[i]
    if (r.status === 'fulfilled' || deadline - Date.now() < 15_000) {
      results.push(r)
      continue
    }
    const [s, w, n, e] = tiles[i]
    const midLat = (s + n) / 2
    const midLng = (w + e) / 2
    const quarters: [number, number, number, number][] = [
      [s, w, midLat, midLng],
      [s, midLng, midLat, e],
      [midLat, w, n, midLng],
      [midLat, midLng, n, e],
    ]
    const parts = await mapLimit(quarters, 2, (q, qi) => overpass(tileQuery(q), i + qi + 1, deadline))
    const failed = parts.find((p) => p.status === 'rejected')
    for (const p of parts) if (p.status === 'fulfilled') results.push(p)
    if (failed) results.push(failed)
  }

  const stats: DiscoveryStats = {
    source: 'OpenStreetMap via Overpass API',
    boundarySource: area.source,
    tiles: tiles.length,
    tilesFailed: 0,
    failedTileErrors: [],
    rawElements: 0,
    duplicatesRemoved: 0,
    outsideBoundary: 0,
    excludedNonProspect: 0,
    businesses: 0,
    outlines: 0,
    complete: true,
  }

  const seenIds = new Set<string>()
  const seenNameSpot = new Set<string>()
  const businesses: DiscoveredBusiness[] = []
  const outlines = new Map<string, PropertyOutline>()

  for (const r of results) {
    if (r.status === 'rejected') {
      stats.tilesFailed++
      stats.failedTileErrors.push(String(r.reason instanceof Error ? r.reason.message : r.reason).slice(0, 160))
      continue
    }
    for (const el of r.value.elements ?? []) {
      stats.rawElements++
      const id = `${el.type}/${el.id}`
      const tags = el.tags ?? {}
      const isOutline = Boolean(el.geometry || el.members)

      if (isOutline) {
        if (outlines.has(id)) {
          stats.duplicatesRemoved++
          continue
        }
        const outline = outlineFrom(el)
        if (!outline) continue
        const [lat, lng] = outline.centroid
        if (area.boundary && !booleanPointInPolygon(point([lng, lat]), area.boundary)) continue
        outlines.set(id, outline)
        continue
      }

      if (seenIds.has(id)) {
        stats.duplicatesRemoved++
        continue
      }
      seenIds.add(id)

      const lat = el.lat ?? el.center?.lat
      const lng = el.lon ?? el.center?.lon
      if (lat == null || lng == null || !tags.name) continue
      if (tags.shop === 'mall' || tags.landuse) continue
      if (tags.amenity && SKIP_AMENITY.test(tags.amenity)) continue
      if (tags.disused || tags['disused:shop'] || tags.abandoned || tags.shop === 'vacant') continue
      if (!isProspectCategory(categoryOf(tags))) {
        stats.excludedNonProspect++
        continue
      }
      if (area.boundary && !booleanPointInPolygon(point([lng, lat]), area.boundary)) {
        stats.outsideBoundary++
        continue
      }

      const spotKey = `${tags.name.toLowerCase()}|${lat.toFixed(4)}|${lng.toFixed(4)}`
      if (seenNameSpot.has(spotKey)) {
        stats.duplicatesRemoved++
        continue
      }
      seenNameSpot.add(spotKey)

      businesses.push({
        osmId: id,
        name: tags.name,
        category: categoryOf(tags),
        address: addressOf(tags),
        phone: tags.phone ?? tags['contact:phone'] ?? null,
        website: tags.website ?? tags['contact:website'] ?? null,
        lat,
        lng,
        tags,
      })
    }
  }

  const unique = mergeSameBusiness(businesses)
  stats.duplicatesRemoved += businesses.length - unique.length
  businesses.length = 0
  businesses.push(...unique)

  stats.businesses = businesses.length
  stats.outlines = outlines.size
  stats.complete = stats.tilesFailed === 0
  if (stats.tilesFailed === tiles.length) {
    throw new Error(`Every map tile failed: ${stats.failedTileErrors[0] ?? 'unknown error'}`)
  }
  return { businesses, outlines: [...outlines.values()], stats }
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
