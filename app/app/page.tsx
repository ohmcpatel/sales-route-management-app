import { headers } from 'next/headers'
import { TodayView } from '@/components/views/today-view'
import { auth } from '@/lib/auth'

export default async function TodayPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  return <TodayView userName={session?.user.name ?? 'there'} />
}
