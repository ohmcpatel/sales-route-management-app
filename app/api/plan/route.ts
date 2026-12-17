import { and, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { places, planStops } from '@/lib/db/schema'
import { DATE_RE, HttpError, requireUser, route } from '@/lib/server/access'

const addSchema = z.object({
  date: z.string().regex(DATE_RE),
  placeIds: z.array(z.string().uuid()).min(1).max(100),
})

export const POST = route(async (req: Request) => {
  const user = await requireUser()
  const parsed = addSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'Pick at least one place and a date.')
  const { date, placeIds } = parsed.data

  const owned = await db
    .select({ id: places.id })
    .from(places)
    .where(and(eq(places.userId, user.id), inArray(places.id, placeIds)))
  if (owned.length !== new Set(placeIds).size) throw new HttpError(404, 'Some of those places are not on your map.')

  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${planStops.position}), -1)` })
    .from(planStops)
    .where(and(eq(planStops.userId, user.id), eq(planStops.planDate, date)))

  const ordered = placeIds.filter((id, i) => placeIds.indexOf(id) === i)
  await db
    .insert(planStops)
    .values(ordered.map((placeId, i) => ({ userId: user.id, placeId, planDate: date, position: Number(max) + 1 + i })))
    .onConflictDoNothing({ target: [planStops.userId, planStops.placeId, planStops.planDate] })

  return Response.json({ ok: true }, { status: 201 })
})

const reorderSchema = z.object({
  date: z.string().regex(DATE_RE),
  ids: z.array(z.string().uuid()).max(300),
})

export const PUT = route(async (req: Request) => {
  const user = await requireUser()
  const parsed = reorderSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'Invalid order.')
  const { date, ids } = parsed.data
  await db.transaction(async (tx) => {
    for (const [position, id] of ids.entries()) {
      await tx
        .update(planStops)
        .set({ position })
        .where(and(eq(planStops.id, id), eq(planStops.userId, user.id), eq(planStops.planDate, date)))
    }
  })
  return Response.json({ ok: true })
})
