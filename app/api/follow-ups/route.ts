import { pool } from '@/lib/db'
import { handleError, requireEmployee } from '@/lib/session'

export async function GET(req: Request) {
  try {
    const session = await requireEmployee()
    const url = new URL(req.url)
    const everyone = url.searchParams.get('scope') === 'team' && session.employee.role === 'manager'
    const { rows } = await pool.query(
      `SELECT f.id, f.due_at AS "dueAt", f.reason, f.status, f.person_id AS "personId", p.name AS "personName",
              p.position AS "personPosition", b.id AS "businessId", b.name AS "businessName", b.address, b.city, b.zip,
              b.lat, b.lng, b.status AS "businessStatus", b.do_not_return AS "doNotReturn", e.name AS "repName"
       FROM follow_ups f JOIN businesses b ON b.id = f.business_id JOIN employees e ON e.id = f.employee_id
       LEFT JOIN people p ON p.id = f.person_id
       WHERE f.status = 'open' AND NOT b.do_not_return ${everyone ? '' : 'AND f.employee_id = $1'}
       ORDER BY f.due_at LIMIT 500`,
      everyone ? [] : [session.employee.id],
    )
    return Response.json({ followUps: rows })
  } catch (err) {
    return handleError(err)
  }
}
