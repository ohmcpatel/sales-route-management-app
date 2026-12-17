import { z } from 'zod'
import { pool } from '@/lib/db'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

const schema = z.object({
  notes: z.string().trim().max(4000).nullable().optional(),
  empCount: z.string().trim().max(20).nullable().optional(),
})

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireEmployee()
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Visit not found')
    const parsed = schema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Invalid edit')
    const { rows } = await pool.query('SELECT employee_id FROM visits WHERE id = $1', [id])
    if (!rows[0]) throw new HttpError(404, 'Visit not found')
    if (rows[0].employee_id !== session.employee.id && session.employee.role !== 'manager') {
      throw new HttpError(403, 'You can only edit your own visits')
    }
    await pool.query(
      `UPDATE visits SET notes = COALESCE($2, notes), emp_count = COALESCE($3, emp_count), edited_at = now(), edited_by = $4 WHERE id = $1`,
      [id, parsed.data.notes ?? null, parsed.data.empCount ?? null, session.employee.id],
    )
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
