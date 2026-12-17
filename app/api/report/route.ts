import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { dayReports, fieldLogs } from '@/lib/db/schema'
import { DATE_RE, HttpError, requireUser, route } from '@/lib/server/access'
import { computeStats } from '@/lib/stats'

export const GET = route(async () => {
  const user = await requireUser()
  const rows = await db
    .select()
    .from(dayReports)
    .where(eq(dayReports.userId, user.id))
    .orderBy(desc(dayReports.reportDate))
    .limit(30)
  return Response.json(rows)
})

const text = z
  .string()
  .trim()
  .max(4000)
  .nullish()
  .transform((v) => v || null)

const reportSchema = z.object({
  date: z.string().regex(DATE_RE),
  wentWell: text,
  improve: text,
  goalsTomorrow: text,
})

export const PUT = route(async (req: Request) => {
  const user = await requireUser()
  const parsed = reportSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'Invalid report.')
  const { date, wentWell, improve, goalsTomorrow } = parsed.data

  const logs = await db
    .select()
    .from(fieldLogs)
    .where(and(eq(fieldLogs.userId, user.id), eq(fieldLogs.logDate, date)))
  const s = computeStats(logs)
  const values = {
    wentWell,
    improve,
    goalsTomorrow,
    contacts: s.contacts,
    sales: s.sales,
    loas: s.scans,
    totalSeconds: s.totalSeconds,
    updatedAt: new Date(),
  }
  const [row] = await db
    .insert(dayReports)
    .values({ userId: user.id, reportDate: date, ...values })
    .onConflictDoUpdate({ target: [dayReports.userId, dayReports.reportDate], set: values })
    .returning()
  return Response.json(row)
})
