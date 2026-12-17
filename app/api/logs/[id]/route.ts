import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { fieldLogs } from '@/lib/db/schema'
import { HttpError, requireUser, route } from '@/lib/server/access'
import { parseLog, syncPlace } from '@/lib/server/logs'

type Ctx = { params: Promise<{ id: string }> }

async function logId(ctx: Ctx) {
  const { id } = await ctx.params
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Interaction not found.')
  return id
}

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const id = await logId(ctx)
  const data = parseLog(await req.json().catch(() => null))
  const placeId = await syncPlace(user.id, data.placeId, data.outcome)
  const [row] = await db
    .update(fieldLogs)
    .set({
      placeId,
      placeName: data.placeName,
      logDate: data.logDate,
      contactName: data.contactName,
      contactRole: data.contactRole,
      employeeCount: data.employeeCount ?? null,
      outcome: data.outcome,
      isSale: data.outcome === 'sale',
      stage: data.stage,
      durationSeconds: data.durationSeconds,
      notes: data.notes,
    })
    .where(and(eq(fieldLogs.id, id), eq(fieldLogs.userId, user.id)))
    .returning()
  if (!row) throw new HttpError(404, 'Interaction not found.')
  return Response.json(row)
})

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser()
  const id = await logId(ctx)
  const [row] = await db
    .delete(fieldLogs)
    .where(and(eq(fieldLogs.id, id), eq(fieldLogs.userId, user.id)))
    .returning({ id: fieldLogs.id })
  if (!row) throw new HttpError(404, 'Interaction not found.')
  return Response.json({ ok: true })
})
