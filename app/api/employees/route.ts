import { asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { employees } from '@/lib/db/schema'
import { handleError } from '@/lib/session'

export async function GET() {
  try {
    const rows = await db
      .select({
        id: employees.id,
        name: employees.name,
        role: employees.role,
        badgeId: employees.badgeId,
        pinHash: employees.pinHash,
        passwordHash: employees.passwordHash,
        isSample: employees.isSample,
      })
      .from(employees)
      .where(eq(employees.active, true))
      .orderBy(asc(employees.createdAt))
    return Response.json({
      employees: rows.map(({ pinHash, passwordHash, ...r }) => ({
        ...r,
        hasPin: Boolean(pinHash),
        needsPassword: !pinHash && Boolean(passwordHash),
      })),
    })
  } catch (err) {
    return handleError(err)
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(60),
  badgeId: z.string().trim().max(20).optional().default(''),
})

export async function POST(req: Request) {
  try {
    const parsed = createSchema.safeParse(await req.json())
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 })
    }
    const existing = await db.select({ id: employees.id, active: employees.active, name: employees.name }).from(employees)
    const dupe = existing.find((e) => e.name.toLowerCase() === parsed.data.name.toLowerCase())
    if (dupe?.active) return Response.json({ error: 'That name is already on the team' }, { status: 409 })
    if (dupe && !dupe.active) {
      await db.update(employees).set({ active: true, badgeId: parsed.data.badgeId || null }).where(eq(employees.id, dupe.id))
      return Response.json({ id: dupe.id })
    }
    const [row] = await db
      .insert(employees)
      .values({ name: parsed.data.name, badgeId: parsed.data.badgeId || null, role: 'rep' })
      .returning({ id: employees.id })
    return Response.json({ id: row.id })
  } catch (err) {
    return handleError(err)
  }
}
