import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { PLACE_STATUSES, places, planStops } from '@/lib/db/schema'
import { COMPLEX_TYPES, type ComplexType } from '@/lib/complexes'
import { HttpError, requireUser, route } from '@/lib/server/access'

type Ctx = { params: Promise<{ id: string }> }

async function placeId(ctx: Ctx) {
  const { id } = await ctx.params
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Place not found.')
  return id
}

const patchSchema = z.object({
  status: z.enum(PLACE_STATUSES).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  complexId: z.string().uuid().nullable().optional(),
  confirmed: z.boolean().optional(),
  complexType: z.enum(Object.keys(COMPLEX_TYPES) as [ComplexType, ...ComplexType[]]).optional(),
})

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const id = await placeId(ctx)
  const parsed = patchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success || Object.keys(parsed.data).length === 0) throw new HttpError(400, 'Nothing to update.')

  const [current] = await db
    .select({ kind: places.kind })
    .from(places)
    .where(and(eq(places.id, id), eq(places.userId, user.id)))
    .limit(1)
  if (!current) throw new HttpError(404, 'Place not found.')

  const { complexId, confirmed, complexType, ...rest } = parsed.data
  const update: Partial<typeof places.$inferInsert> = { ...rest }

  if (complexId !== undefined) {
    if (current.kind !== 'business') throw new HttpError(400, 'Only businesses can be moved between complexes.')
    if (complexId) {
      const [target] = await db
        .select({ id: places.id })
        .from(places)
        .where(and(eq(places.id, complexId), eq(places.userId, user.id), eq(places.kind, 'complex')))
        .limit(1)
      if (!target) throw new HttpError(404, 'Complex not found.')
    }
    update.complexId = complexId
    update.groupingLocked = true
  }
  if (confirmed !== undefined || complexType !== undefined) {
    if (current.kind !== 'complex') throw new HttpError(400, 'Only complexes can be confirmed.')
    if (confirmed !== undefined) update.confirmed = confirmed
    if (complexType !== undefined) update.complexType = complexType
  }
  if (rest.name !== undefined && current.kind === 'complex') update.officialName = true

  const [row] = await db
    .update(places)
    .set(update)
    .where(and(eq(places.id, id), eq(places.userId, user.id)))
    .returning()
  if (!row) throw new HttpError(404, 'Place not found.')

  if (confirmed && current.kind === 'complex') {
    await db
      .update(places)
      .set({ groupingLocked: true })
      .where(and(eq(places.userId, user.id), eq(places.complexId, id)))
  }
  return Response.json(row)
})

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const id = await placeId(ctx)
  const [row] = await db
    .delete(places)
    .where(and(eq(places.id, id), eq(places.userId, user.id)))
    .returning({ id: places.id })
  if (!row) throw new HttpError(404, 'Place not found.')
  await db.delete(planStops).where(and(eq(planStops.placeId, id), eq(planStops.userId, user.id)))
  await db
    .update(places)
    .set({ complexId: null, groupingLocked: true })
    .where(and(eq(places.userId, user.id), eq(places.complexId, id)))
  return Response.json({ ok: true })
})
