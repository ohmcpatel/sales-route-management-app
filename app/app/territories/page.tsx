import { TerritoriesView } from '@/components/field/territories-view'
import { getSession } from '@/lib/session'

export default async function TerritoriesPage() {
  const session = await getSession()
  return <TerritoriesView isManager={session?.employee.role === 'manager'} />
}
