import { z } from 'zod'
import { businessInput, createBusiness } from '@/lib/biz-server'
import { pool } from '@/lib/db'
import { dedupeKey } from '@/lib/fieldtrack'
import { parseSearch, searchBusinesses } from '@/lib/search'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export const maxDuration = 120

export async function GET(req: Request) {
  try {
    await requireEmployee()
    const q = new URL(req.url).searchParams.get('q')?.slice(0, 120) ?? ''
    const parsed = parseSearch(q)
    if (!parsed) throw new HttpError(400, 'Include a business type and a 5-digit ZIP, like "gas station 33578"')
    const results = await searchBusinesses(parsed)
    const keys = results.map((r) => dedupeKey({ name: r.name, address: r.address, lat: r.lat, lng: r.lng }))
    const ids = results.map((r) => r.osmId).filter(Boolean)
    const { rows } = await pool.query(
      'SELECT id, dedupe_key, osm_id FROM businesses WHERE dedupe_key = ANY($1) OR osm_id = ANY($2)',
      [keys, ids],
    )
    const byKey = new Map(rows.map((r) => [r.dedupe_key, r.id]))
    const byOsm = new Map(rows.filter((r) => r.osm_id).map((r) => [r.osm_id, r.id]))
    return Response.json({
      zip: parsed.zip,
      label: parsed.label,
      results: results.map((r, i) => ({ ...r, trackedId: byOsm.get(r.osmId) ?? byKey.get(keys[i]) ?? null })),
    })
  } catch (err) {
    return handleError(err)
  }
}

const bulk = z.object({ places: z.array(businessInput).min(1).max(300) })

export async function POST(req: Request) {
  try {
    const session = await requireEmployee()
    const parsed = bulk.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid places')
    let added = 0
    let skipped = 0
    for (const place of parsed.data.places) {
      const res = await createBusiness(place, session)
      if (res.duplicate) skipped++
      else added++
    }
    return Response.json({ added, skipped })
  } catch (err) {
    return handleError(err)
  }
}
