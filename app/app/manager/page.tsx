import { redirect } from 'next/navigation'
import { ManagerDashboard } from '@/components/manager/manager-dashboard'
import { ManagerGate } from '@/components/manager/manager-gate'
import { getSession } from '@/lib/session'

export default async function ManagerPage() {
  const session = await getSession()
  if (!session) redirect('/')
  if (session.employee.role !== 'manager') redirect('/app')
  if (!session.managerUnlocked) {
    return <ManagerGate name={session.employee.name} hasPassword={Boolean(session.employee.passwordHash)} />
  }
  return <ManagerDashboard />
}
