import { and, count, eq, inArray } from 'drizzle-orm'
import { qualifyBatch } from '@/lib/ai'
import { db } from '@/lib/db'
import { stops, territories } from '@/lib/db/schema'
import { reorderRoute } from '@/lib/route-order'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export const maxDuration = 60

const BATCH = 30
const PARALLEL = 3

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { employee } = await requireEmployee()
    const { id } = await ctx.params
    const [territory] = await db
      .select()
      .from(territories)
      .where(and(eq(territories.id, id), eq(territories.employeeId, employee.id)))
    if (!territory) throw new HttpError(404, 'Territory not found')

    const pending = await db
      .select({ id: stops.id, name: stops.name, category: stops.category, address: stops.address })
      .from(stops)
      .where(and(eq(stops.territoryId, id), eq(stops.aiStatus, 'pending')))
      .limit(BATCH * PARALLEL)

    const profile = territory.profileSnapshot ?? ''
    const chunks: (typeof pending)[] = []
    for (let i = 0; i < pending.length; i += BATCH) chunks.push(pending.slice(i, i + BATCH))

    const results = await Promise.allSettled(chunks.map((chunk) => qualifyBatch(profile, chunk)))
    for (const [index, result] of results.entries()) {
      if (result.status === 'rejected') {
        console.error('[fieldroute] qualify batch failed', result.reason)
        await db
          .update(stops)
          .set({ aiStatus: 'error' })
          .where(inArray(stops.id, chunks[index].map((c) => c.id)))
        continue
      }
      await Promise.all(
        result.value.map((r) =>
          db
            .update(stops)
            .set({
              aiStatus: 'done',
              aiScore: r.score,
              aiReason: r.reason,
              status: r.qualified ? 'pending' : 'disqualified',
            })
            .where(eq(stops.id, r.id)),
        ),
      )
    }

    const [{ remaining }] = await db
      .select({ remaining: count() })
      .from(stops)
      .where(and(eq(stops.territoryId, id), eq(stops.aiStatus, 'pending')))

    if (remaining === 0) {
      // Anything the AI could not score stays visible as a candidate rather than being lost.
      await db
        .update(stops)
        .set({ aiStatus: 'done', status: 'pending', aiReason: 'AI unavailable - review manually' })
        .where(and(eq(stops.territoryId, id), eq(stops.aiStatus, 'error')))
      await reorderRoute(id)
      if (territory.status === 'qualifying') {
        await db.update(territories).set({ status: 'active' }).where(eq(territories.id, id))
      }
    }

    const [{ total }] = await db.select({ total: count() }).from(stops).where(eq(stops.territoryId, id))
    const [{ qualified }] = await db
      .select({ qualified: count() })
      .from(stops)
      .where(and(eq(stops.territoryId, id), inArray(stops.status, ['pending', 'completed', 'skipped'])))

    return Response.json({ remaining, total, qualified, done: remaining === 0 })
  } catch (err) {
    return handleError(err)
  }
}
