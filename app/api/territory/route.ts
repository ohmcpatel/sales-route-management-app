import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getProfile } from '@/lib/ai'
import { db } from '@/lib/db'
import { stops, territories } from '@/lib/db/schema'
import { discoverBusinesses, resolveZip } from '@/lib/discovery'
import { resolveEmployeeScope } from '@/lib/scope'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export const maxDuration = 120

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const { employeeId } = await resolveEmployeeScope(url.searchParams.get('employeeId'))
    const territoryId = url.searchParams.get('territoryId')

    const [territory] = await db
      .select()
      .from(territories)
      .where(
        territoryId
          ? and(eq(territories.id, territoryId), eq(territories.employeeId, employeeId))
          : and(eq(territories.employeeId, employeeId), inArray(territories.status, ['qualifying', 'active'])),
      )
      .orderBy(desc(territories.createdAt))
      .limit(1)

    if (!territory) return Response.json({ territory: null, stops: [] })

    const rows = await db
      .select()
      .from(stops)
      .where(and(eq(stops.territoryId, territory.id), eq(stops.employeeId, employeeId)))
      .orderBy(asc(stops.routeOrder), asc(stops.name))

    return Response.json({ territory, stops: rows })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: Request) {
  try {
    const { employee } = await requireEmployee()
    const parsed = z
      .object({ zip: z.string().trim().regex(/^\d{5}$/, 'Enter a 5-digit US zip code') })
      .safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid zip')

    const open = await db
      .select({ id: territories.id, zip: territories.zip })
      .from(territories)
      .where(and(eq(territories.employeeId, employee.id), inArray(territories.status, ['qualifying', 'active'])))
    if (open.length) {
      throw new HttpError(409, `Finish or close zip ${open[0].zip} before starting a new one`)
    }

    const area = await resolveZip(parsed.data.zip)
    const businesses = await discoverBusinesses(area)
    if (businesses.length === 0) {
      throw new HttpError(404, `No businesses found on the map for ${parsed.data.zip}`)
    }

    const profile = await getProfile()
    const [territory] = await db
      .insert(territories)
      .values({
        employeeId: employee.id,
        zip: area.zip,
        status: 'qualifying',
        boundary: area.boundary,
        centerLat: area.center[0],
        centerLng: area.center[1],
        source: area.source,
        profileSnapshot: profile,
      })
      .returning()

    for (let i = 0; i < businesses.length; i += 200) {
      await db
        .insert(stops)
        .values(
          businesses.slice(i, i + 200).map((b) => ({
            territoryId: territory.id,
            employeeId: employee.id,
            osmId: b.osmId,
            name: b.name,
            category: b.category,
            address: b.address,
            phone: b.phone,
            website: b.website,
            lat: b.lat,
            lng: b.lng,
            aiStatus: 'pending',
            status: 'unscored',
          })),
        )
        .onConflictDoNothing()
    }

    return Response.json({ territory, found: businesses.length })
  } catch (err) {
    return handleError(err)
  }
}
