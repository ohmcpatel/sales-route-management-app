import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { OUTCOMES, places, type Outcome, type PlaceStatus } from '@/lib/db/schema'
import { STAGES, type Stage } from '@/lib/loa'
import { DATE_RE, HttpError } from './access'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null))

export const logInput = z.object({
  placeId: z.string().uuid().nullish(),
  placeName: z.string().trim().min(1, 'Business name is required').max(160),
  logDate: z.string().regex(DATE_RE),
  contactName: optionalText(120),
  contactRole: optionalText(80),
  employeeCount: z.number().int().min(0).max(100000).nullish(),
  outcome: z.enum(OUTCOMES),
  stage: z.enum(STAGES).default('visited'),
  durationSeconds: z.number().int().min(0).max(60 * 60 * 8).default(0),
  notes: optionalText(2000),
})

/** Nobody to talk to means no intro; talking to someone is at least an intro. */
function consistentStage(outcome: Outcome, stage: Stage): Stage {
  if (outcome === 'no_contact') return 'visited'
  return stage === 'visited' ? 'intro' : stage
}

export function parseLog(body: unknown) {
  const parsed = logInput.safeParse(body)
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid interaction.')
  return { ...parsed.data, stage: consistentStage(parsed.data.outcome, parsed.data.stage) }
}

const STATUS_FOR: Record<Outcome, PlaceStatus> = {
  no_contact: 'visited',
  not_interested: 'not_interested',
  callback: 'callback',
  pitched: 'visited',
  sale: 'sale',
}

/** Confirms the place belongs to the user, then reflects the latest outcome on the map pin. */
export async function syncPlace(userId: string, placeId: string | null | undefined, outcome: Outcome) {
  if (!placeId) return null
  const [row] = await db
    .update(places)
    .set({ status: STATUS_FOR[outcome], lastVisitedAt: new Date() })
    .where(and(eq(places.id, placeId), eq(places.userId, userId)))
    .returning({ id: places.id })
  if (!row) throw new HttpError(404, 'That place is not on your map.')
  return row.id
}
