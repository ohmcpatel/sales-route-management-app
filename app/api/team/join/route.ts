import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { teamMembers, teams } from '@/lib/db/schema'
import { getMembership, HttpError, requireUser, route } from '@/lib/server/access'

const schema = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/) })

export const POST = route(async (req: Request) => {
  const me = await requireUser()
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'Join codes are 6 letters or numbers.')
  if (await getMembership(me.id)) throw new HttpError(409, 'Leave your current team before joining another.')

  const [team] = await db.select({ id: teams.id }).from(teams).where(eq(teams.joinCode, parsed.data.code))
  if (!team) throw new HttpError(404, 'No team uses that code. Double-check it with your manager.')

  const inserted = await db
    .insert(teamMembers)
    .values({ userId: me.id, teamId: team.id, role: 'member' })
    .onConflictDoNothing()
    .returning()
  if (inserted.length === 0) throw new HttpError(409, 'You are already on a team.')
  return Response.json(await getMembership(me.id), { status: 201 })
})
