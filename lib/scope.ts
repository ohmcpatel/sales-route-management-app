import { HttpError, requireEmployee } from './session'

/** Reps can only read their own data; an unlocked manager can read anyone's. */
export async function resolveEmployeeScope(requestedId: string | null) {
  const session = await requireEmployee()
  if (!requestedId || requestedId === session.employee.id) {
    return { session, employeeId: session.employee.id }
  }
  if (!session.managerUnlocked) throw new HttpError(403, 'Manager access required')
  return { session, employeeId: requestedId }
}

export function isValidDate(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value))
}
