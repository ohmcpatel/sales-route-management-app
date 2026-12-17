import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { employees } from '@/lib/db/schema'
import { endSession, getSession, handleError, hashPassword, startSession, verifyPassword } from '@/lib/session'

const MAX_FAILURES = 5
const LOCK_MS = 15 * 60_000

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return Response.json({ user: null })
    const { employee } = session
    return Response.json({
      user: {
        id: employee.id,
        name: employee.name,
        role: employee.role,
        badgeId: employee.badgeId,
        dailyGoal: employee.dailyGoal,
        managerUnlocked: employee.role === 'manager',
      },
    })
  } catch (err) {
    return handleError(err)
  }
}

const schema = z.object({
  employeeId: z.string().uuid(),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits'),
  password: z.string().max(200).optional(),
})

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json())
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid sign-in' }, { status: 400 })
    }
    const { employeeId, pin, password } = parsed.data
    const [employee] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.active, true)))
    if (!employee) return Response.json({ error: 'Employee not found' }, { status: 404 })

    if (employee.pinLockedUntil && employee.pinLockedUntil.getTime() > Date.now()) {
      const mins = Math.ceil((employee.pinLockedUntil.getTime() - Date.now()) / 60_000)
      return Response.json({ error: `Too many attempts. Try again in ${mins} min.` }, { status: 429 })
    }

    if (!employee.pinHash) {
      if (employee.passwordHash) {
        if (!password || !(await verifyPassword(password, employee.passwordHash))) {
          return Response.json({ error: 'Enter your manager password to set a PIN', needsPassword: true }, { status: 401 })
        }
      }
      await db
        .update(employees)
        .set({ pinHash: await hashPassword(pin), pinFailures: 0, pinLockedUntil: null })
        .where(eq(employees.id, employee.id))
      await startSession(employee.id)
      return Response.json({ ok: true, created: true })
    }

    if (!(await verifyPassword(pin, employee.pinHash))) {
      const failures = employee.pinFailures + 1
      const locked = failures >= MAX_FAILURES
      await db
        .update(employees)
        .set({ pinFailures: locked ? 0 : failures, pinLockedUntil: locked ? new Date(Date.now() + LOCK_MS) : null })
        .where(eq(employees.id, employee.id))
      return Response.json(
        { error: locked ? 'Too many attempts. Locked for 15 minutes.' : `Wrong PIN. ${MAX_FAILURES - failures} tries left.` },
        { status: 401 },
      )
    }

    await db.update(employees).set({ pinFailures: 0, pinLockedUntil: null }).where(eq(employees.id, employee.id))
    await startSession(employee.id)
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE() {
  await endSession()
  return Response.json({ ok: true })
}
