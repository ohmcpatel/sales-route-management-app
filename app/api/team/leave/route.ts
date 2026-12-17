import { and, eq, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { teamMembers, teams } from '@/lib/db/schema'
import { getMembership, HttpError, requireUser, route } from '@/lib/server/access'

export const POST = route(async () => {
  const me = await requireUser()
  const membership = await getMembership(me.id)
  if (!membership) throw new HttpError(400, 'You are not on a team.')

  const others = await db
    .select({ userId: teamMembers.userId, role: teamMembers.role })
    .from(teamMembers)
    .where(and(eq(teamMembers.teamId, membership.teamId), ne(teamMembers.userId, me.id)))

  if (membership.role === 'manager' && others.length > 0 && !others.some((o) => o.role === 'manager')) {
    throw new HttpError(409, 'Promote someone else to manager before you leave.')
  }

  await db.transaction(async (tx) => {
    await tx.delete(teamMembers).where(eq(teamMembers.userId, me.id))
    if (others.length === 0) await tx.delete(teams).where(eq(teams.id, membership.teamId))
  })
  return Response.json({ ok: true })
})
