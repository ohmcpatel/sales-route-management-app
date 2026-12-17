import { and, asc, eq, gte, inArray, isNotNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { employees, stops, territories } from '@/lib/db/schema'
import { isValidDate } from '@/lib/scope'
import { handleError, HttpError, requireManager } from '@/lib/session'
import { addStopToTotals, emptyTotals, type DayTotals } from '@/lib/stats'

function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export async function GET(req: Request) {
  try {
    await requireManager()
    const url = new URL(req.url)
    const date = url.searchParams.get('date')
    if (!isValidDate(date)) throw new HttpError(400, 'Invalid date')
    const weekStart = shiftDate(date, -6)

    const team = await db
      .select({
        id: employees.id,
        name: employees.name,
        role: employees.role,
        badgeId: employees.badgeId,
        dailyGoal: employees.dailyGoal,
      })
      .from(employees)
      .where(eq(employees.active, true))
      .orderBy(asc(employees.createdAt))

    const recent = await db
      .select({
        employeeId: stops.employeeId,
        visitDate: stops.visitDate,
        status: stops.status,
        contacts: stops.contacts,
        visitedAt: stops.visitedAt,
      })
      .from(stops)
      .where(
        and(
          isNotNull(stops.visitDate),
          gte(stops.visitDate, weekStart),
          inArray(stops.status, ['completed', 'skipped']),
        ),
      )

    const openTerritories = await db
      .select({ id: territories.id, employeeId: territories.employeeId, zip: territories.zip, status: territories.status })
      .from(territories)
      .where(inArray(territories.status, ['qualifying', 'active']))

    const openIds = openTerritories.map((t) => t.id)
    const openStops = openIds.length
      ? await db
          .select({ territoryId: stops.territoryId, status: stops.status })
          .from(stops)
          .where(inArray(stops.territoryId, openIds))
      : []

    const weekDates = Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i))

    const members = team.map((m) => {
      const mine = recent.filter((r) => r.employeeId === m.id)
      const today = emptyTotals()
      const week: Record<string, DayTotals> = Object.fromEntries(weekDates.map((d) => [d, emptyTotals()]))
      let lastActive: Date | null = null
      for (const r of mine) {
        if (r.visitDate === date) addStopToTotals(today, r)
        if (r.visitDate && week[r.visitDate]) addStopToTotals(week[r.visitDate], r)
        if (r.visitDate === date && r.visitedAt && (!lastActive || r.visitedAt > lastActive)) lastActive = r.visitedAt
      }
      const territory = openTerritories.find((t) => t.employeeId === m.id) ?? null
      let route = null
      if (territory) {
        const ts = openStops.filter((s) => s.territoryId === territory.id)
        const routed = ts.filter((s) => s.status !== 'disqualified' && s.status !== 'unscored')
        route = {
          id: territory.id,
          zip: territory.zip,
          status: territory.status,
          total: routed.length,
          done: routed.filter((s) => s.status === 'completed' || s.status === 'skipped').length,
          completed: routed.filter((s) => s.status === 'completed').length,
        }
      }
      return {
        ...m,
        today,
        lastActive,
        route,
        week: weekDates.map((d) => ({ date: d, ...week[d] })),
      }
    })

    return Response.json({ date, weekDates, members })
  } catch (err) {
    return handleError(err)
  }
}
