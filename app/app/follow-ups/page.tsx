import { FollowUpsView } from '@/components/field/follow-ups-view'
import { getSession } from '@/lib/session'

export default async function FollowUpsPage() {
  const session = await getSession()
  return <FollowUpsView isManager={session?.employee.role === 'manager'} />
}
