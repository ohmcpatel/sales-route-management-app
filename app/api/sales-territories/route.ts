import { z } from 'zod'
import { pool } from '@/lib/db'
import { handleError, HttpError, requireEmployee, requireManager } from '@/lib/session'

export async function GET() {
  try {
    const session = await requireEmployee()
    const isManager = session.employee.role === 'manager'
    const { rows } = await pool.query(
      `SELECT t.id, t.name, t.city, t.zips, t.notes,
        COALESCE(json_agg(json_build_object('id', e.id, 'name', e.name)) FILTER (WHERE e.id IS NOT NULL), '[]') AS reps,
        (SELECT count(*) FROM businesses b WHERE b.zip = ANY(t.zips))::int AS total,
        (SELECT count(*) FROM businesses b WHERE b.zip = ANY(t.zips) AND b.visit_count > 0)::int AS visited,
        (SELECT count(*) FROM businesses b WHERE b.zip = ANY(t.zips) AND b.next_follow_up_at IS NOT NULL AND NOT b.do_not_return)::int AS "followUps",
        (SELECT count(*) FROM businesses b WHERE b.zip = ANY(t.zips) AND b.do_not_return)::int AS dnr
       FROM sales_territories t
       LEFT JOIN territory_assignments a ON a.territory_id = t.id
       LEFT JOIN employees e ON e.id = a.employee_id
       ${isManager ? '' : 'WHERE t.id IN (SELECT territory_id FROM territory_assignments WHERE employee_id = $1)'}
       GROUP BY t.id ORDER BY t.name`,
      isManager ? [] : [session.employee.id],
    )
    return Response.json({ territories: rows })
  } catch (err) {
    return handleError(err)
  }
}

export const territorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  city: z.string().trim().max(80).optional().nullable(),
  zips: z.array(z.string().regex(/^\d{5}$/, 'ZIPs must be 5 digits')).min(1, 'Add at least one ZIP').max(50),
  notes: z.string().trim().max(1000).optional().nullable(),
  repIds: z.array(z.string().uuid()).max(50).default([]),
})

export async function POST(req: Request) {
  try {
    const session = await requireManager()
    const parsed = territorySchema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid territory')
    const { name, city, zips, notes, repIds } = parsed.data
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query(
        'INSERT INTO sales_territories (name, city, zips, notes, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [name, city || null, [...new Set(zips)], notes || null, session.employee.id],
      )
      for (const rep of repIds) {
        await client.query(
          'INSERT INTO territory_assignments (territory_id, employee_id, assigned_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [rows[0].id, rep, session.employee.id],
        )
      }
      await client.query('COMMIT')
      return Response.json({ id: rows[0].id }, { status: 201 })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  } catch (err) {
    return handleError(err)
  }
}
