import { redirect } from 'next/navigation'
import { AppHeader } from '@/components/shell/app-header'
import { BottomNav } from '@/components/shell/bottom-nav'
import { getSession } from '@/lib/session'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect('/')
  const { employee } = session
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader name={employee.name} role={employee.role} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))]">{children}</div>
      <BottomNav />
    </div>
  )
}
