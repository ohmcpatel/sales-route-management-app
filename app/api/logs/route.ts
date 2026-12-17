import { db } from '@/lib/db'
import { fieldLogs } from '@/lib/db/schema'
import { requireUser, route } from '@/lib/server/access'
import { parseLog, syncPlace } from '@/lib/server/logs'

export const POST = route(async (req: Request) => {
  const user = await requireUser()
  const data = parseLog(await req.json().catch(() => null))
  const placeId = await syncPlace(user.id, data.placeId, data.outcome)
  const [row] = await db
    .insert(fieldLogs)
    .values({
      userId: user.id,
      placeId,
      placeName: data.placeName,
      logDate: data.logDate,
      contactName: data.contactName,
      contactRole: data.contactRole,
      employeeCount: data.employeeCount ?? null,
      outcome: data.outcome,
      isSale: data.outcome === 'sale',
      stage: data.stage,
      durationSeconds: data.durationSeconds,
      notes: data.notes,
    })
    .returning()
  return Response.json(row, { status: 201 })
})
