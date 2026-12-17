import { z } from 'zod'
import { pool } from '@/lib/db'
import { handleError, HttpError, requireManager } from '@/lib/session'

const schema = z.object({
  employeeId: z.string().uuid(),
  goal: z.number().int().min(1).max(1000),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export async function POST(req: Request) {
  try {
    const session = await requireManager()
    const parsed = schema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid goal')
    const { employeeId, goal, effectiveDate } = parsed.data
    await pool.query(
      `INSERT INTO daily_goals (employee_id, effective_date, goal, set_by) VALUES ($1,$2,$3,$4)
       ON CONFLICT (employee_id, effective_date) DO UPDATE SET goal = EXCLUDED.goal, set_by = EXCLUDED.set_by, created_at = now()`,
      [employeeId, effectiveDate, goal, session.employee.id],
    )
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
