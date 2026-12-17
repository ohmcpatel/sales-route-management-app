import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { employees } from '@/lib/db/schema'
import { handleError, HttpError, requireManager } from '@/lib/session'

const patchSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  badgeId: z.string().trim().max(20).optional(),
  dailyGoal: z.number().int().min(1).max(30).optional(),
})

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireManager()
    const { id } = await ctx.params
    const parsed = patchSchema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Invalid input')
    const { badgeId, ...rest } = parsed.data
    await db
      .update(employees)
      .set({ ...rest, ...(badgeId !== undefined ? { badgeId: badgeId || null } : {}) })
      .where(eq(employees.id, id))
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireManager()
    const { id } = await ctx.params
    if (id === session.employee.id) throw new HttpError(400, 'You cannot remove yourself')
    await db.update(employees).set({ active: false }).where(eq(employees.id, id))
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
