import { and, eq, gte, lte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { fieldLogs } from '@/lib/db/schema'
import { computeLoa, countStages } from '@/lib/loa'
import { HttpError, parseDate, requireUser, route } from '@/lib/server/access'
import { shiftDate } from '@/lib/stats'

const ALLOWED_DAYS = new Set([1, 7, 30, 90])

export const GET = route(async (req: Request) => {
  const user = await requireUser()
  const params = new URL(req.url).searchParams
  const end = parseDate(params.get('date'))
  const days = Number(params.get('days') ?? 30)
  if (!ALLOWED_DAYS.has(days)) throw new HttpError(400, 'days must be 1, 7, 30, or 90')
  const start = shiftDate(end, -(days - 1))

  const rows = await db
    .select({ stage: fieldLogs.stage })
    .from(fieldLogs)
    .where(and(eq(fieldLogs.userId, user.id), gte(fieldLogs.logDate, start), lte(fieldLogs.logDate, end)))

  return Response.json({ start, end, days, ...computeLoa(countStages(rows.map((r) => r.stage))) })
})
