import { parseDate, requireUser, route } from '@/lib/server/access'
import { loadDay } from '@/lib/server/day'

export const GET = route(async (req: Request) => {
  const user = await requireUser()
  const date = parseDate(new URL(req.url).searchParams.get('date'))
  return Response.json(await loadDay(user.id, date))
})
