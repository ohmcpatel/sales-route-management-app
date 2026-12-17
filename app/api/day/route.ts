import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { employees, stops, territories } from '@/lib/db/schema'
import { isValidDate, resolveEmployeeScope } from '@/lib/scope'
import { handleError, HttpError } from '@/lib/session'
import { addStopToTotals, emptyTotals } from '@/lib/stats'

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const date = url.searchParams.get('date')
    if (!isValidDate(date)) throw new HttpError(400, 'Invalid date')
    const { employeeId } = await resolveEmployeeScope(url.searchParams.get('employeeId'))

    const [employee] = await db
      .select({ id: employees.id, name: employees.name, badgeId: employees.badgeId, dailyGoal: employees.dailyGoal })
      .from(employees)
      .where(eq(employees.id, employeeId))
    if (!employee) throw new HttpError(404, 'Employee not found')

    const rows = await db
      .select({
        id: stops.id,
        territoryId: stops.territoryId,
        name: stops.name,
        address: stops.address,
        category: stops.category,
        status: stops.status,
        empCount: stops.empCount,
        managerOwner: stops.managerOwner,
        notes: stops.notes,
        contacts: stops.contacts,
        visitedAt: stops.visitedAt,
        lat: stops.lat,
        lng: stops.lng,
      })
      .from(stops)
      .where(
        and(
          eq(stops.employeeId, employeeId),
          eq(stops.visitDate, date),
          inArray(stops.status, ['completed', 'skipped']),
        ),
      )
      .orderBy(asc(stops.visitedAt))

    const totals = emptyTotals()
    for (const r of rows) addStopToTotals(totals, r)

    const territoryIds = [...new Set(rows.map((r) => r.territoryId))]
    const zips = territoryIds.length
      ? (
          await db
            .select({ zip: territories.zip })
            .from(territories)
            .where(inArray(territories.id, territoryIds))
        ).map((t) => t.zip)
      : []

    return Response.json({
      date,
      employee,
      zips: [...new Set(zips)],
      totals,
      visits: rows.filter((r) => r.status === 'completed'),
      skipped: rows.filter((r) => r.status === 'skipped'),
    })
  } catch (err) {
    return handleError(err)
  }
}
