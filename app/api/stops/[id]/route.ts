import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { stops } from '@/lib/db/schema'
import { handleError, HttpError, requireEmployee } from '@/lib/session'
import { sanitizeContacts } from '@/lib/stats'
import { reorderRoute } from '@/lib/route-order'

const patchSchema = z.object({
  status: z.enum(['pending', 'completed', 'skipped', 'disqualified']).optional(),
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  empCount: z.string().max(30).optional(),
  managerOwner: z.string().max(80).optional(),
  notes: z.string().max(1000).optional(),
  contacts: z.array(z.unknown()).max(40).optional(),
})

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { employee } = await requireEmployee()
    const { id } = await ctx.params
    const parsed = patchSchema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Invalid visit data')

    const [stop] = await db
      .select()
      .from(stops)
      .where(and(eq(stops.id, id), eq(stops.employeeId, employee.id)))
    if (!stop) throw new HttpError(404, 'Stop not found')

    const { status, visitDate, contacts, ...fields } = parsed.data
    const update: Partial<typeof stops.$inferInsert> = { ...fields }
    if (contacts) update.contacts = sanitizeContacts(contacts)

    if (status) {
      update.status = status
      if (status === 'completed' || status === 'skipped') {
        update.visitDate = visitDate ?? new Date().toISOString().slice(0, 10)
        update.visitedAt = new Date()
      } else {
        update.visitDate = null
        update.visitedAt = null
      }
    }

    const [saved] = await db.update(stops).set(update).where(eq(stops.id, id)).returning()

    const routingChanged =
      status && (status === 'disqualified') !== (stop.status === 'disqualified')
    if (routingChanged) await reorderRoute(stop.territoryId)

    return Response.json({ stop: saved })
  } catch (err) {
    return handleError(err)
  }
}
