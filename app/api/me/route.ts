import { z } from 'zod'
import { db } from '@/lib/db'
import { profiles } from '@/lib/db/schema'
import { getGoals, getMembership, HttpError, requireUser, route } from '@/lib/server/access'

export const GET = route(async () => {
  const user = await requireUser()
  const [goals, membership] = await Promise.all([getGoals(user.id), getMembership(user.id)])
  return Response.json({
    user: { id: user.id, name: user.name, email: user.email },
    goals,
    membership,
  })
})

const goalsSchema = z.object({
  contactGoal: z.number().int().min(1).max(200),
  salesGoal: z.number().int().min(0).max(50),
})

export const PATCH = route(async (req: Request) => {
  const user = await requireUser()
  const parsed = goalsSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'Goals must be whole numbers (contacts 1-200, sales 0-50).')
  const { contactGoal, salesGoal } = parsed.data
  await db
    .insert(profiles)
    .values({ userId: user.id, contactGoal, salesGoal })
    .onConflictDoUpdate({ target: profiles.userId, set: { contactGoal, salesGoal, updatedAt: new Date() } })
  return Response.json({ contactGoal, salesGoal })
})
