import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { teamMembers, user } from '@/lib/db/schema'
import { assertCanViewMember, getMembership, HttpError, parseDate, requireUser, route } from '@/lib/server/access'
import { loadDay } from '@/lib/server/day'

type Ctx = { params: Promise<{ userId: string }> }

export const GET = route(async (req: Request, ctx: Ctx) => {
  const me = await requireUser()
  const { userId } = await ctx.params
  await assertCanViewMember(me.id, userId)
  const date = parseDate(new URL(req.url).searchParams.get('date'))
  const [[person], day] = await Promise.all([
    db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, userId)),
    loadDay(userId, date),
  ])
  return Response.json({ person, ...day })
})

async function requireManagerOver(meId: string, targetId: string) {
  const mine = await getMembership(meId)
  if (!mine || mine.role !== 'manager') throw new HttpError(403, 'Only managers can change team roles.')
  const [target] = await db
    .select()
    .from(teamMembers)
    .where(and(eq(teamMembers.userId, targetId), eq(teamMembers.teamId, mine.teamId)))
  if (!target) throw new HttpError(404, 'That person is not on your team.')
  return { mine, target }
}

async function managerCount(teamId: string) {
  const rows = await db
    .select({ userId: teamMembers.userId })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.role, 'manager')))
  return rows.length
}

const roleSchema = z.object({ role: z.enum(['member', 'lead', 'manager']) })

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const me = await requireUser()
  const { userId } = await ctx.params
  const parsed = roleSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'Choose member, team lead, or manager.')
  const { mine, target } = await requireManagerOver(me.id, userId)
  if (target.role === 'manager' && parsed.data.role !== 'manager' && (await managerCount(mine.teamId)) <= 1) {
    throw new HttpError(409, 'A team needs at least one manager.')
  }
  await db.update(teamMembers).set({ role: parsed.data.role }).where(eq(teamMembers.userId, userId))
  return Response.json({ ok: true })
})

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const me = await requireUser()
  const { userId } = await ctx.params
  if (userId === me.id) throw new HttpError(400, 'Use "Leave team" to remove yourself.')
  await requireManagerOver(me.id, userId)
  await db.delete(teamMembers).where(eq(teamMembers.userId, userId))
  return Response.json({ ok: true })
})
