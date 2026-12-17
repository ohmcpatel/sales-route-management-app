import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { point } from '@turf/helpers'
import type { MultiPolygon, Polygon } from 'geojson'

export type GroupableBusiness = {
  osmId: string
  name: string
  tags: Record<string, string>
  lat: number
  lng: number
}

export type PropertyOutline = {
  osmId: string
  tags: Record<string, string>
  geometry: Polygon | MultiPolygon
  areaM2: number
  centroid: [number, number]
}

import type { ComplexType } from './complex-labels'
export { COMPLEX_TYPES, type ComplexType } from './complex-labels'

export type ComplexEvidence = 'mapped_property' | 'shared_building' | 'shared_address' | 'proximity'

export type DetectedComplex = {
  key: string
  name: string
  officialName: boolean
  type: ComplexType
  evidence: ComplexEvidence
  memberIds: string[]
  lat: number
  lng: number
  address: string | null
}

const PROPERTY_NAME =
  /\b(plaza|center|centre|crossing|crossings|commons|shoppes|shops|square|village|market|marketplace|station|park|mall|town|court|corners|galleria|promenade|place|exchange|landing|pointe|walk|row|parkway|junction)\b/i

const GROCERY = /^(supermarket|wholesale)$/
const BIG_BOX = /^(department_store|doityourself|hardware|general|variety_store|furniture|electronics|sports|pet|books|craft|garden_centre|mall)$/
const OFFICE_CATS = /^(office|healthcare)=|^amenity=(dentist|doctors|clinic)$/

const PROXIMITY_METERS = 70
const MAX_CLUSTER_SPAN_METERS = 350
const MIN_EMPTY_PROPERTY_M2 = 8000

function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const dy = (aLat - bLat) * 111_320
  const dx = (aLng - bLng) * 111_320 * Math.cos(((aLat + bLat) / 2) * (Math.PI / 180))
  return Math.hypot(dx, dy)
}

function normStreet(s: string | undefined) {
  if (!s) return ''
  return s
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\b(road)\b/g, 'rd')
    .replace(/\b(street)\b/g, 'st')
    .replace(/\b(avenue)\b/g, 'ave')
    .replace(/\b(boulevard)\b/g, 'blvd')
    .replace(/\b(drive)\b/g, 'dr')
    .replace(/\b(highway)\b/g, 'hwy')
    .replace(/\b(parkway)\b/g, 'pkwy')
    .replace(/\b(lane)\b/g, 'ln')
    .replace(/\b(north)\b/g, 'n')
    .replace(/\b(south)\b/g, 's')
    .replace(/\b(east)\b/g, 'e')
    .replace(/\b(west)\b/g, 'w')
    .replace(/\s+/g, ' ')
    .trim()
}

function categoryKey(tags: Record<string, string>) {
  for (const k of ['shop', 'amenity', 'office', 'healthcare', 'craft', 'leisure', 'tourism']) {
    if (tags[k]) return `${k}=${tags[k]}`
  }
  return 'business'
}

function isPropertyOutline(tags: Record<string, string>) {
  return Boolean(tags.landuse || tags.shop === 'mall' || tags.amenity === 'marketplace')
}

function bboxContains(geom: Polygon | MultiPolygon, lat: number, lng: number) {
  const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0])
  for (const ring of rings) {
    let minX = 180
    let maxX = -180
    let minY = 90
    let maxY = -90
    for (const [x, y] of ring) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    if (lng >= minX && lng <= maxX && lat >= minY && lat <= maxY) return true
  }
  return false
}

function classify(members: GroupableBusiness[], outline?: PropertyOutline): ComplexType {
  const cats = members.map((m) => categoryKey(m.tags))
  const hasGrocery = members.some((m) => m.tags.shop && GROCERY.test(m.tags.shop))
  const officeShare = cats.length ? cats.filter((c) => OFFICE_CATS.test(c)).length / cats.length : 0
  const retailShare = cats.length ? cats.filter((c) => c.startsWith('shop=') || /^amenity=(restaurant|fast_food|cafe|bar|ice_cream)$/.test(c)).length / cats.length : 0
  const tags = outline?.tags ?? {}

  if (tags.shop === 'mall') return 'shopping_center'
  if (hasGrocery) return 'grocery_anchored'
  if (tags.building === 'office' || officeShare >= 0.6) {
    return tags.landuse === 'commercial' && (outline?.areaM2 ?? 0) > 40_000 ? 'business_park' : 'office_complex'
  }
  if (officeShare >= 0.25 && retailShare >= 0.25 && members.length >= 3) return 'mixed_use'
  if (tags.landuse === 'retail') {
    if ((outline?.areaM2 ?? 0) > 60_000 && members.some((m) => m.tags.shop && BIG_BOX.test(m.tags.shop))) return 'retail_park'
    return members.length >= 3 ? 'shopping_center' : 'strip_mall'
  }
  if (tags.landuse === 'commercial') return (outline?.areaM2 ?? 0) > 40_000 ? 'business_park' : 'commercial_plaza'
  if (outline) return 'commercial_plaza'
  return members.length >= 3 ? 'strip_mall' : 'storefront_cluster'
}

function anchorOf(members: GroupableBusiness[]) {
  const score = (m: GroupableBusiness) => {
    if (m.tags.shop && GROCERY.test(m.tags.shop)) return 3
    if (m.tags.shop && BIG_BOX.test(m.tags.shop)) return 2
    if (m.tags.brand) return 1
    return 0
  }
  const best = [...members].sort((a, b) => score(b) - score(a))[0]
  return best && score(best) > 0 ? best : null
}

function commonAddress(members: GroupableBusiness[]) {
  const counts = new Map<string, { label: string; n: number }>()
  for (const m of members) {
    const num = m.tags['addr:housenumber']
    const street = m.tags['addr:street']
    if (!num || !street) continue
    const key = `${num}|${normStreet(street)}`
    const entry = counts.get(key) ?? { label: `${num} ${street}`, n: 0 }
    entry.n++
    counts.set(key, entry)
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.label ?? null
}

function commonStreet(members: GroupableBusiness[]) {
  const counts = new Map<string, { label: string; n: number }>()
  for (const m of members) {
    const street = m.tags['addr:street']
    if (!street) continue
    const key = normStreet(street)
    const entry = counts.get(key) ?? { label: street, n: 0 }
    entry.n++
    counts.set(key, entry)
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.label ?? null
}

function suggestName(members: GroupableBusiness[], type: ComplexType, nearbyStreet: string | null) {
  const anchor = anchorOf(members)
  const address = commonAddress(members)
  const street = commonStreet(members) ?? nearbyStreet
  const officeLike = type === 'office_complex' || type === 'business_park'
  if (anchor && !officeLike) return `${anchor.name} center`
  if (address) return officeLike ? `Offices at ${address}` : `Plaza at ${address}`
  if (street) return officeLike ? `Offices on ${street}` : `Plaza on ${street}`
  return officeLike ? 'Unnamed office property' : 'Unnamed commercial property'
}

function centroidOf(members: GroupableBusiness[]): [number, number] {
  const lat = members.reduce((s, m) => s + m.lat, 0) / members.length
  const lng = members.reduce((s, m) => s + m.lng, 0) / members.length
  return [lat, lng]
}

function nearestStreet(lat: number, lng: number, businesses: GroupableBusiness[], maxMeters = 300) {
  let best: { street: string; d: number } | null = null
  for (const b of businesses) {
    const street = b.tags['addr:street']
    if (!street) continue
    const d = metersBetween(lat, lng, b.lat, b.lng)
    if (d <= maxMeters && (!best || d < best.d)) best = { street, d }
  }
  return best?.street ?? null
}

/**
 * Groups individual businesses into shopping and office complexes using, in order of
 * confidence: mapped property outlines, shared buildings, shared street addresses with
 * different suites, and close proximity on the same street. Every business keeps its
 * own identity; a complex only references its members.
 */
export function detectComplexes(businesses: GroupableBusiness[], outlines: PropertyOutline[]) {
  const properties = outlines.filter((o) => isPropertyOutline(o.tags)).sort((a, b) => a.areaM2 - b.areaM2)
  const buildings = outlines.filter((o) => !isPropertyOutline(o.tags)).sort((a, b) => a.areaM2 - b.areaM2)

  const membersOf = new Map<string, GroupableBusiness[]>()
  const assigned = new Set<string>()

  for (const b of businesses) {
    const pt = point([b.lng, b.lat])
    const host =
      properties.find((o) => bboxContains(o.geometry, b.lat, b.lng) && booleanPointInPolygon(pt, o.geometry)) ??
      buildings.find((o) => bboxContains(o.geometry, b.lat, b.lng) && booleanPointInPolygon(pt, o.geometry))
    if (!host) continue
    const list = membersOf.get(host.osmId) ?? []
    list.push(b)
    membersOf.set(host.osmId, list)
  }

  const complexes: DetectedComplex[] = []
  let emptyProperties = 0

  for (const o of [...properties, ...buildings]) {
    const members = membersOf.get(o.osmId) ?? []
    const named = Boolean(o.tags.name) && (o.tags.shop === 'mall' || PROPERTY_NAME.test(o.tags.name))
    const isProperty = isPropertyOutline(o.tags)
    const emptyButSubstantial = isProperty && members.length < 2 && o.areaM2 >= MIN_EMPTY_PROPERTY_M2

    if (members.length < 2 && !named && !emptyButSubstantial) continue
    if (members.length < 2 && !isProperty && !named) continue

    for (const m of members) assigned.add(m.osmId)
    const type = classify(members, o)
    const nearby = nearestStreet(o.centroid[0], o.centroid[1], businesses)
    if (members.length === 0) emptyProperties++
    complexes.push({
      key: o.osmId,
      name: o.tags.name && (named || members.length >= 2) ? o.tags.name : suggestName(members, type, nearby),
      officialName: Boolean(o.tags.name) && (named || members.length >= 2),
      type,
      evidence: isProperty ? 'mapped_property' : 'shared_building',
      memberIds: members.map((m) => m.osmId),
      lat: o.centroid[0],
      lng: o.centroid[1],
      address: commonAddress(members),
    })
  }

  const remaining = businesses.filter((b) => !assigned.has(b.osmId))

  const byAddress = new Map<string, GroupableBusiness[]>()
  for (const b of remaining) {
    const num = b.tags['addr:housenumber']
    const street = normStreet(b.tags['addr:street'])
    if (!num || !street) continue
    const key = `${num}|${street}`
    const list = byAddress.get(key) ?? []
    list.push(b)
    byAddress.set(key, list)
  }
  for (const [key, members] of byAddress) {
    if (members.length < 2) continue
    const spread = Math.max(...members.map((m) => metersBetween(m.lat, m.lng, members[0].lat, members[0].lng)))
    if (spread > MAX_CLUSTER_SPAN_METERS) continue
    for (const m of members) assigned.add(m.osmId)
    const type = classify(members)
    const [lat, lng] = centroidOf(members)
    complexes.push({
      key: `addr:${key}`,
      name: suggestName(members, type, null),
      officialName: false,
      type,
      evidence: 'shared_address',
      memberIds: members.map((m) => m.osmId),
      lat,
      lng,
      address: commonAddress(members),
    })
  }

  const loose = businesses.filter((b) => !assigned.has(b.osmId))
  const parent = loose.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (let i = 0; i < loose.length; i++) {
    for (let j = i + 1; j < loose.length; j++) {
      const a = loose[i]
      const b = loose[j]
      if (metersBetween(a.lat, a.lng, b.lat, b.lng) > PROXIMITY_METERS) continue
      const sa = normStreet(a.tags['addr:street'])
      const sb = normStreet(b.tags['addr:street'])
      if (sa && sb && sa !== sb) continue
      parent[find(i)] = find(j)
    }
  }
  const clusters = new Map<number, GroupableBusiness[]>()
  loose.forEach((b, i) => {
    const root = find(i)
    const list = clusters.get(root) ?? []
    list.push(b)
    clusters.set(root, list)
  })
  for (const members of clusters.values()) {
    if (members.length < 2) continue
    const [lat, lng] = centroidOf(members)
    const span = Math.max(...members.map((m) => metersBetween(m.lat, m.lng, lat, lng))) * 2
    if (span > MAX_CLUSTER_SPAN_METERS) continue
    for (const m of members) assigned.add(m.osmId)
    const type = classify(members)
    const firstId = members.map((m) => m.osmId).sort()[0]
    complexes.push({
      key: `near:${firstId}`,
      name: suggestName(members, type, nearestStreet(lat, lng, businesses)),
      officialName: false,
      type,
      evidence: 'proximity',
      memberIds: members.map((m) => m.osmId),
      lat,
      lng,
      address: commonAddress(members),
    })
  }

  return {
    complexes,
    ungrouped: businesses.filter((b) => !assigned.has(b.osmId)).map((b) => b.osmId),
    emptyProperties,
  }
}
