import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { employees } from '@/lib/db/schema'
import {
  handleError,
  hashPassword,
  HttpError,
  lockManager,
  requireEmployee,
  unlockManager,
  verifyPassword,
} from '@/lib/session'

const attempts = new Map<string, { count: number; until: number }>()

export async function POST(req: Request) {
  try {
    const { employee } = await requireEmployee()
    if (employee.role !== 'manager') throw new HttpError(403, 'Only managers can open the dashboard')

    const gate = attempts.get(employee.id)
    if (gate && gate.until > Date.now()) {
      throw new HttpError(429, 'Too many attempts. Try again in a few minutes.')
    }

    const parsed = z.object({ password: z.string().min(1).max(200) }).safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Enter a password')
    const { password } = parsed.data

    if (!employee.passwordHash) {
      if (password.length < 8) throw new HttpError(400, 'Choose a password with at least 8 characters')
      await db.update(employees).set({ passwordHash: await hashPassword(password) }).where(eq(employees.id, employee.id))
      await unlockManager(employee.id)
      return Response.json({ ok: true, created: true })
    }

    const valid = await verifyPassword(password, employee.passwordHash)
    if (!valid) {
      const count = (gate?.count ?? 0) + 1
      attempts.set(employee.id, { count, until: count >= 5 ? Date.now() + 5 * 60_000 : 0 })
      throw new HttpError(401, 'Incorrect password')
    }
    attempts.delete(employee.id)
    await unlockManager(employee.id)
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE() {
  try {
    const { employee } = await requireEmployee()
    await lockManager(employee.id)
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
