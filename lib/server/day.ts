import { and, asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { dayReports, fieldLogs, places, planStops } from '@/lib/db/schema'
import { computeStats } from '@/lib/stats'
import { getGoals } from './access'

export async function loadDay(userId: string, date: string) {
  const [logs, stops, [report], goals] = await Promise.all([
    db
      .select()
      .from(fieldLogs)
      .where(and(eq(fieldLogs.userId, userId), eq(fieldLogs.logDate, date)))
      .orderBy(asc(fieldLogs.createdAt)),
    db
      .select({
        id: planStops.id,
        position: planStops.position,
        place: places,
      })
      .from(planStops)
      .innerJoin(places, and(eq(places.id, planStops.placeId), eq(places.userId, userId)))
      .where(and(eq(planStops.userId, userId), eq(planStops.planDate, date)))
      .orderBy(asc(planStops.position), asc(planStops.createdAt)),
    db
      .select()
      .from(dayReports)
      .where(and(eq(dayReports.userId, userId), eq(dayReports.reportDate, date))),
    getGoals(userId),
  ])
  return { date, logs, stops, report: report ?? null, goals, stats: computeStats(logs) }
}
