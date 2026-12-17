import { Suspense } from 'react'
import { MapHome } from '@/components/field/map-home'
import { getSession } from '@/lib/session'

export default async function BusinessesPage() {
  const session = await getSession()
  return (
    <Suspense>
      <MapHome isManager={session?.employee.role === 'manager'} initialView="list" />
    </Suspense>
  )
}
