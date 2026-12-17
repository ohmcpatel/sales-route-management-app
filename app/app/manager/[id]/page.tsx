import { eq } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import { EmployeeDetail } from '@/components/manager/employee-detail'
import { db } from '@/lib/db'
import { employees } from '@/lib/db/schema'
import { getSession } from '@/lib/session'

export default async function EmployeePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ date?: string }>
}) {
  const session = await getSession()
  if (!session?.managerUnlocked) redirect('/app/manager')
  const { id } = await params
  const { date } = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const [employee] = await db
    .select({ id: employees.id, name: employees.name, badgeId: employees.badgeId, dailyGoal: employees.dailyGoal, role: employees.role, active: employees.active })
    .from(employees)
    .where(eq(employees.id, id))
  if (!employee || !employee.active) notFound()
  return (
    <EmployeeDetail
      employee={employee}
      isSelf={employee.id === session.employee.id}
      initialDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined}
    />
  )
}
