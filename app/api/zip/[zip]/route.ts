import { and, asc, eq, isNotNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { places } from '@/lib/db/schema'
import { discoverBusinesses, resolveZip } from '@/lib/discovery'
import { HttpError, requireUser, route } from '@/lib/server/access'

export const maxDuration = 120

const COMPLEX_SELECTORS = [
  '["shop"="mall"]["name"]',
  '["landuse"="retail"]["name"]',
  '["amenity"="marketplace"]["name"]',
  '["building"="retail"]["name"]',
  '["building"="commercial"]["name"]',
  '["office"="coworking"]["name"]',
]

type Ctx = { params: Promise<{ zip: string }> }

export const GET = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const { zip } = await ctx.params
  if (!/^\d{5}$/.test(zip)) throw new HttpError(400, 'Enter a 5-digit US zip code.')
  const params = new URL(req.url).searchParams
  const kind: 'complex' | 'business' = params.get('kind') === 'complex' ? 'complex' : 'business'
  const refresh = params.get('refresh') === '1'

  let area
  try {
    area = await resolveZip(zip)
  } catch {
    throw new HttpError(404, `We couldn't find zip code ${zip}.`)
  }

  const [already] = await db
    .select({ id: places.id })
    .from(places)
    .where(and(eq(places.userId, user.id), eq(places.zip, zip), eq(places.kind, kind), isNotNull(places.osmId)))
    .limit(1)

  let discovered = 0
  if (!already || refresh) {
    let found
    try {
      found = await discoverBusinesses(area, kind === 'complex' ? COMPLEX_SELECTORS : undefined)
    } catch {
      throw new HttpError(503, 'The business directory is busy. Please try again in a moment.')
    }
    discovered = found.length
    for (let i = 0; i < found.length; i += 400) {
      const chunk = found.slice(i, i + 400)
      if (chunk.length === 0) continue
      await db
        .insert(places)
        .values(
          chunk.map((b) => ({
            userId: user.id,
            osmId: b.osmId,
            name: b.name,
            kind,
            category: b.category,
            address: b.address,
            zip,
            lat: b.lat,
            lng: b.lng,
          })),
        )
        .onConflictDoNothing({ target: [places.userId, places.osmId] })
    }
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
    discovered,
    places: rows,
  })
})
