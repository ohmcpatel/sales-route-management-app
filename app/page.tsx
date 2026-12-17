import { redirect } from 'next/navigation'
import { LoginScreen } from '@/components/login/login-screen'
import { getSession } from '@/lib/session'

export default async function Page() {
  const session = await getSession()
  if (session) redirect('/app')
  return <LoginScreen />
}
