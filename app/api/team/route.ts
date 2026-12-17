import { randomBytes } from 'node:crypto'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { dayReports, fieldLogs, profiles, teamMembers, teams, user } from '@/lib/db/schema'
import { canOversee, getMembership, HttpError, parseDate, requireUser, route } from '@/lib/server/access'
import { computeStats } from '@/lib/stats'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function newJoinCode() {
  const bytes = randomBytes(6)
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export const GET = route(async (req: Request) => {
  const me = await requireUser()
  const membership = await getMembership(me.id)
  if (!membership) return Response.json({ membership: null, members: [] })

  const members = await db
    .select({ userId: teamMembers.userId, role: teamMembers.role, name: user.name, email: user.email })
    .from(teamMembers)
    .innerJoin(user, eq(user.id, teamMembers.userId))
    .where(eq(teamMembers.teamId, membership.teamId))
    .orderBy(asc(user.name))

  const oversee = canOversee(membership.role)
  if (!oversee) {
    return Response.json({
      membership,
      members: members.map((m) => ({ userId: m.userId, role: m.role, name: m.name })),
    })
  }

  const date = parseDate(new URL(req.url).searchParams.get('date'))
  const ids = members.map((m) => m.userId)
  const [logs, reports, goals] = await Promise.all([
    db
      .select()
      .from(fieldLogs)
      .where(and(inArray(fieldLogs.userId, ids), eq(fieldLogs.logDate, date))),
    db
      .select({ userId: dayReports.userId })
      .from(dayReports)
      .where(and(inArray(dayReports.userId, ids), eq(dayReports.reportDate, date))),
    db.select().from(profiles).where(inArray(profiles.userId, ids)),
  ])

  const reported = new Set(reports.map((r) => r.userId))
  return Response.json({
    membership,
    date,
    members: members.map((m) => {
      const g = goals.find((p) => p.userId === m.userId)
      return {
        ...m,
        stats: computeStats(logs.filter((l) => l.userId === m.userId)),
        goals: { contactGoal: g?.contactGoal ?? 20, salesGoal: g?.salesGoal ?? 2, scanGoal: g?.scanGoal ?? 10 },
        reported: reported.has(m.userId),
      }
    }),
  })
})

const createSchema = z.object({ name: z.string().trim().min(2, 'Team name is too short').max(60) })

export const POST = route(async (req: Request) => {
  const me = await requireUser()
  const parsed = createSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid team name.')
  if (await getMembership(me.id)) throw new HttpError(409, 'Leave your current team before creating a new one.')

  await db.transaction(async (tx) => {
    const [team] = await tx
      .insert(teams)
      .values({ name: parsed.data.name, joinCode: newJoinCode(), createdBy: me.id })
      .returning()
    const inserted = await tx
      .insert(teamMembers)
      .values({ userId: me.id, teamId: team.id, role: 'manager' })
      .onConflictDoNothing()
      .returning()
    if (inserted.length === 0) throw new HttpError(409, 'You are already on a team.')
  })
  return Response.json(await getMembership(me.id), { status: 201 })
})
