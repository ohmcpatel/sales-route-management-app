import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { planStops } from '@/lib/db/schema'
import { HttpError, requireUser, route } from '@/lib/server/access'

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const { id } = await ctx.params
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Stop not found.')
  const [row] = await db
    .delete(planStops)
    .where(and(eq(planStops.id, id), eq(planStops.userId, user.id)))
    .returning({ id: planStops.id })
  if (!row) throw new HttpError(404, 'Stop not found.')
  return Response.json({ ok: true })
})
