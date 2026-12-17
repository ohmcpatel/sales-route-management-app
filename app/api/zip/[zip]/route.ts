import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { places, zipScans } from '@/lib/db/schema'
import { detectComplexes } from '@/lib/complexes'
import { discoverZip, resolveZip, type DiscoveryStats } from '@/lib/discovery'
import { HttpError, requireUser, route } from '@/lib/server/access'

export const maxDuration = 300

type Ctx = { params: Promise<{ zip: string }> }

export type ScanStats = DiscoveryStats & {
  complexesDetected: number
  emptyProperties: number
  scannedAt: string
}

export const GET = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const { zip } = await ctx.params
  if (!/^\d{5}$/.test(zip)) throw new HttpError(400, 'Enter a 5-digit US zip code.')
  const refresh = new URL(req.url).searchParams.get('refresh') === '1'

  let area
  try {
    area = await resolveZip(zip)
  } catch {
    throw new HttpError(404, `We couldn't find zip code ${zip}.`)
  }

  const [prior] = await db
    .select()
    .from(zipScans)
    .where(and(eq(zipScans.userId, user.id), eq(zipScans.zip, zip)))
    .limit(1)

  let scan = prior?.stats as ScanStats | undefined
  if (!prior || refresh) {
    let found
    try {
      found = await discoverZip(area)
    } catch (err) {
      console.error('[discovery]', zip, err)
      throw new HttpError(503, 'The map directory is busy. Please try again in a minute.')
    }
    const grouped = detectComplexes(found.businesses, found.outlines)

    for (let i = 0; i < found.businesses.length; i += 400) {
      await db
        .insert(places)
        .values(
          found.businesses.slice(i, i + 400).map((b) => ({
            userId: user.id,
            osmId: b.osmId,
            name: b.name,
            kind: 'business' as const,
            category: b.category,
            address: b.address,
            zip,
            lat: b.lat,
            lng: b.lng,
          })),
        )
        .onConflictDoNothing({ target: [places.userId, places.osmId] })
    }

    for (let i = 0; i < grouped.complexes.length; i += 200) {
      await db
        .insert(places)
        .values(
          grouped.complexes.slice(i, i + 200).map((c) => ({
            userId: user.id,
            osmId: c.key,
            name: c.name,
            kind: 'complex' as const,
            category: null,
            address: c.address,
            zip,
            lat: c.lat,
            lng: c.lng,
            complexType: c.type,
            complexEvidence: c.evidence,
            officialName: c.officialName,
          })),
        )
        .onConflictDoUpdate({
          target: [places.userId, places.osmId],
          set: {
            complexType: sql`CASE WHEN ${places.confirmed} THEN ${places.complexType} ELSE excluded.complex_type END`,
            complexEvidence: sql`excluded.complex_evidence`,
            officialName: sql`excluded.official_name`,
          },
        })
    }

    const keys = grouped.complexes.map((c) => c.key)
    const complexRows = keys.length
      ? await db
          .select({ id: places.id, osmId: places.osmId })
          .from(places)
          .where(and(eq(places.userId, user.id), eq(places.kind, 'complex'), inArray(places.osmId, keys)))
      : []
    const idByKey = new Map(complexRows.map((r) => [r.osmId, r.id]))

    for (const c of grouped.complexes) {
      const complexId = idByKey.get(c.key)
      if (!complexId || c.memberIds.length === 0) continue
      await db
        .update(places)
        .set({ complexId })
        .where(
          and(
            eq(places.userId, user.id),
            eq(places.kind, 'business'),
            eq(places.groupingLocked, false),
            inArray(places.osmId, c.memberIds),
          ),
        )
    }

    scan = {
      ...found.stats,
      complexesDetected: grouped.complexes.length,
      emptyProperties: grouped.emptyProperties,
      scannedAt: new Date().toISOString(),
    }
    await db
      .insert(zipScans)
      .values({ userId: user.id, zip, stats: scan })
      .onConflictDoUpdate({ target: [zipScans.userId, zipScans.zip], set: { stats: scan, scannedAt: new Date() } })
  }

  const rows = await db
    .select()
    .from(places)
    .where(and(eq(places.userId, user.id), eq(places.zip, zip)))
    .orderBy(asc(places.name))

  return Response.json({
    zip,
    center: area.center,
    bbox: area.bbox,
    boundary: area.boundary,
    scan: scan ?? null,
    places: rows,
  })
})
