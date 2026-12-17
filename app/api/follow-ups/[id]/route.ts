import { z } from 'zod'
import { pool } from '@/lib/db'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

const schema = z.object({
  action: z.enum(['done', 'dismiss', 'reschedule']),
  dueAt: z.string().datetime({ offset: true }).optional(),
})

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireEmployee()
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Follow-up not found')
    const parsed = schema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Invalid update')
    const { rows } = await pool.query('SELECT employee_id, business_id FROM follow_ups WHERE id = $1', [id])
    const fu = rows[0]
    if (!fu) throw new HttpError(404, 'Follow-up not found')
    if (fu.employee_id !== session.employee.id && session.employee.role !== 'manager') throw new HttpError(403, 'Not your follow-up')
    const { action, dueAt } = parsed.data
    if (action === 'reschedule') {
      if (!dueAt) throw new HttpError(400, 'Pick a new date')
      await pool.query('UPDATE follow_ups SET due_at = $2 WHERE id = $1', [id, dueAt])
    } else {
      await pool.query(
        `UPDATE follow_ups SET status = $2, completed_at = now(), completed_by = $3 WHERE id = $1`,
        [id, action === 'done' ? 'done' : 'dismissed', session.employee.id],
      )
    }
    await pool.query(
      `UPDATE businesses SET next_follow_up_at = (SELECT min(due_at) FROM follow_ups WHERE business_id = $1 AND status = 'open') WHERE id = $1`,
      [fu.business_id],
    )
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
