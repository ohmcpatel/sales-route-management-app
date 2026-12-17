import { DashboardView } from '@/components/field/dashboard-view'
import { getSession } from '@/lib/session'

export default async function DashboardPage() {
  const session = await getSession()
  return <DashboardView isManager={session?.employee.role === 'manager'} />
}
