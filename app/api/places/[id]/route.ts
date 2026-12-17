import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { PLACE_STATUSES, places, planStops } from '@/lib/db/schema'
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
})

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const id = await placeId(ctx)
  const parsed = patchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success || Object.keys(parsed.data).length === 0) throw new HttpError(400, 'Nothing to update.')
  const [row] = await db
    .update(places)
    .set(parsed.data)
    .where(and(eq(places.id, id), eq(places.userId, user.id)))
    .returning()
  if (!row) throw new HttpError(404, 'Place not found.')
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
  return Response.json({ ok: true })
})
