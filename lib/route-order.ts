import { eq } from 'drizzle-orm'
import { db } from './db'
import { stops } from './db/schema'
import { sweepOrder } from './discovery'

export async function reorderRoute(territoryId: string) {
  const rows = await db
    .select({ id: stops.id, lat: stops.lat, lng: stops.lng, status: stops.status })
    .from(stops)
    .where(eq(stops.territoryId, territoryId))
  const routed = sweepOrder(rows.filter((r) => r.status !== 'disqualified'))
  const others = rows.filter((r) => r.status === 'disqualified')
  await Promise.all([
    ...routed.map((r, i) => db.update(stops).set({ routeOrder: i + 1 }).where(eq(stops.id, r.id))),
    ...others.map((r) => db.update(stops).set({ routeOrder: 100000 }).where(eq(stops.id, r.id))),
  ])
}
