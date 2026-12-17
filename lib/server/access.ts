import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { profiles, teamMembers, teams, type TeamRole } from '@/lib/db/schema'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function getSessionUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

export async function requireUser() {
  const user = await getSessionUser()
  if (!user) throw new HttpError(401, 'Please sign in again.')
  return user
}

export async function getMembership(userId: string) {
  const [row] = await db
    .select({
      teamId: teamMembers.teamId,
      role: teamMembers.role,
      teamName: teams.name,
      joinCode: teams.joinCode,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .where(eq(teamMembers.userId, userId))
  return row ?? null
}

export function canOversee(role: TeamRole | undefined | null) {
  return role === 'lead' || role === 'manager'
}

/** Leads and managers may read results of anyone on their own team. */
export async function assertCanViewMember(viewerId: string, targetId: string) {
  if (viewerId === targetId) return
  const viewer = await getMembership(viewerId)
  if (!viewer || !canOversee(viewer.role)) throw new HttpError(403, 'Only team leads and managers can view this.')
  const [target] = await db
    .select({ userId: teamMembers.userId })
    .from(teamMembers)
    .where(and(eq(teamMembers.userId, targetId), eq(teamMembers.teamId, viewer.teamId)))
  if (!target) throw new HttpError(404, 'That person is not on your team.')
}

export async function getGoals(userId: string) {
  const [row] = await db.select().from(profiles).where(eq(profiles.userId, userId))
  return { contactGoal: row?.contactGoal ?? 20, salesGoal: row?.salesGoal ?? 2, scanGoal: row?.scanGoal ?? 10 }
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function parseDate(value: string | null | undefined) {
  if (!value || !DATE_RE.test(value)) throw new HttpError(400, 'A valid date (YYYY-MM-DD) is required.')
  return value
}

export function handleError(err: unknown) {
  if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status })
  console.error('[fieldroute] unexpected error', err)
  return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
}

export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args)
    } catch (err) {
      return handleError(err)
    }
  }
}
