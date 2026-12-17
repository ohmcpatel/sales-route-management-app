import { MemberView } from '@/components/views/member-view'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>
  searchParams: Promise<{ date?: string }>
}) {
  const [{ userId }, { date }] = await Promise.all([params, searchParams])
  return <MemberView userId={userId} initialDate={date && DATE_RE.test(date) ? date : undefined} />
}
