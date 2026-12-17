import { pool } from '@/lib/db'
import { dateInTz } from '@/lib/fieldtrack'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

const TZ = 'America/New_York'

function mondayOf(date: string) {
  const d = new Date(`${date}T12:00:00Z`)
  const day = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - day)
  return d.toISOString().slice(0, 10)
}

async function repStats(employeeId: string, date: string) {
  const week = mondayOf(date)
  const month = `${date.slice(0, 7)}-01`
  const { rows } = await pool.query(
    `SELECT
      (SELECT count(*) FROM visits WHERE employee_id = $1 AND visit_date = $2)::int AS attempts,
      (SELECT count(DISTINCT business_id) FROM visits WHERE employee_id = $1 AND visit_date = $2)::int AS businesses,
      (SELECT count(*) FROM visits WHERE employee_id = $1 AND visit_date = $2 AND outcome IN ('completed','follow_up'))::int AS successful,
      (SELECT count(DISTINCT person_id) FROM interactions WHERE employee_id = $1 AND interacted_on = $2)::int AS people,
      (SELECT count(*) FROM follow_ups WHERE completed_by = $1 AND status = 'done' AND (completed_at AT TIME ZONE '${TZ}')::date = $2::date)::int AS "followUpsDone",
      (SELECT count(*) FROM businesses WHERE created_by = $1 AND (created_at AT TIME ZONE '${TZ}')::date = $2::date)::int AS "newBusinesses",
      (SELECT count(DISTINCT business_id) FROM visits WHERE employee_id = $1 AND visit_date >= $3 AND visit_date <= $2)::int AS week,
      (SELECT count(DISTINCT business_id) FROM visits WHERE employee_id = $1 AND visit_date >= $4 AND visit_date <= $2)::int AS month,
      (SELECT count(*) FROM follow_ups f JOIN businesses b ON b.id = f.business_id WHERE f.employee_id = $1 AND f.status = 'open' AND NOT b.do_not_return
         AND (f.due_at AT TIME ZONE '${TZ}')::date <= $2::date)::int AS "followUpsDue",
      COALESCE((SELECT goal FROM daily_goals WHERE employee_id = $1 AND effective_date <= $2 ORDER BY effective_date DESC LIMIT 1),
               (SELECT daily_goal FROM employees WHERE id = $1)) AS goal`,
    [employeeId, date, week, month],
  )
  return rows[0]
}

export async function GET(req: Request) {
  try {
    const session = await requireEmployee()
    const isManager = session.employee.role === 'manager'
    const url = new URL(req.url)
    const date = url.searchParams.get('date') ?? dateInTz(new Date(), TZ)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Invalid date')
    const requested = url.searchParams.get('employee')
    const employeeId = isManager && requested && /^[0-9a-f-]{36}$/.test(requested) ? requested : session.employee.id

    const start = new Date(`${date}T12:00:00Z`)
    start.setUTCDate(start.getUTCDate() - 6)
    const weekStart = start.toISOString().slice(0, 10)

    const [mine, daily, outcomes] = await Promise.all([
      repStats(employeeId, date),
      pool.query(
        `SELECT visit_date AS date, count(*)::int AS attempts, count(DISTINCT business_id)::int AS businesses
         FROM visits WHERE employee_id = $1 AND visit_date BETWEEN $2 AND $3 GROUP BY visit_date ORDER BY visit_date`,
        [employeeId, weekStart, date],
      ),
      pool.query(
        `SELECT outcome, count(*)::int AS n FROM visits WHERE employee_id = $1 AND visit_date BETWEEN $2 AND $3 GROUP BY outcome`,
        [employeeId, weekStart, date],
      ),
    ])

    let team: unknown[] | null = null
    let zips: unknown[] | null = null
    if (isManager) {
      const reps = await pool.query(`SELECT id, name, role, is_sample AS "isSample" FROM employees WHERE active ORDER BY name`)
      team = await Promise.all(reps.rows.map(async (r) => ({ ...r, ...(await repStats(r.id, date)) })))
      const z = await pool.query(
        `SELECT zip, count(*)::int AS total, count(*) FILTER (WHERE visit_count > 0)::int AS visited,
                count(*) FILTER (WHERE status = 'completed')::int AS completed,
                count(*) FILTER (WHERE do_not_return)::int AS dnr,
                count(*) FILTER (WHERE next_follow_up_at IS NOT NULL AND NOT do_not_return)::int AS "followUps"
         FROM businesses WHERE zip IS NOT NULL GROUP BY zip ORDER BY zip`,
      )
      zips = z.rows
    }

    return Response.json({
      date,
      weekStart,
      employeeId,
      stats: mine,
      daily: daily.rows,
      outcomes: outcomes.rows,
      team,
      zips,
    })
  } catch (err) {
    return handleError(err)
  }
}
