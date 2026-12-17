import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { stops, territories } from '@/lib/db/schema'
import { resolveEmployeeScope } from '@/lib/scope'
import { handleError } from '@/lib/session'
import { addStopToTotals, emptyTotals, type DayTotals } from '@/lib/stats'

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const { employeeId } = await resolveEmployeeScope(url.searchParams.get('employeeId'))

    const visited = await db
      .select({
        visitDate: stops.visitDate,
        status: stops.status,
        contacts: stops.contacts,
      })
      .from(stops)
      .where(
        and(
          eq(stops.employeeId, employeeId),
          isNotNull(stops.visitDate),
          inArray(stops.status, ['completed', 'skipped']),
        ),
      )

    const byDay = new Map<string, DayTotals>()
    for (const s of visited) {
      const key = s.visitDate as string
      if (!byDay.has(key)) byDay.set(key, emptyTotals())
      addStopToTotals(byDay.get(key)!, s)
    }
    const days = [...byDay.entries()]
      .map(([date, totals]) => ({ date, ...totals }))
      .sort((a, b) => b.date.localeCompare(a.date))

    const terrs = await db
      .select()
      .from(territories)
      .where(eq(territories.employeeId, employeeId))
      .orderBy(desc(territories.createdAt))

    const stopRows = terrs.length
      ? await db
          .select({ territoryId: stops.territoryId, status: stops.status })
          .from(stops)
          .where(eq(stops.employeeId, employeeId))
      : []

    const territoryStats = terrs.map((t) => {
      const mine = stopRows.filter((s) => s.territoryId === t.id)
      const routed = mine.filter((s) => s.status !== 'disqualified' && s.status !== 'unscored')
      const done = routed.filter((s) => s.status === 'completed' || s.status === 'skipped').length
      return {
        id: t.id,
        zip: t.zip,
        status: t.status,
        createdAt: t.createdAt,
        completedAt: t.completedAt,
        found: mine.length,
        qualified: routed.length,
        done,
        completed: mine.filter((s) => s.status === 'completed').length,
      }
    })

    return Response.json({ days, territories: territoryStats })
  } catch (err) {
    return handleError(err)
  }
}
