import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { territories } from '@/lib/db/schema'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { employee } = await requireEmployee()
    const { id } = await ctx.params
    const parsed = z.object({ action: z.enum(['complete', 'abandon']) }).safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Invalid action')

    const [territory] = await db
      .select({ id: territories.id })
      .from(territories)
      .where(and(eq(territories.id, id), eq(territories.employeeId, employee.id)))
    if (!territory) throw new HttpError(404, 'Territory not found')

    await db
      .update(territories)
      .set({
        status: parsed.data.action === 'complete' ? 'completed' : 'abandoned',
        completedAt: new Date(),
      })
      .where(eq(territories.id, id))
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
