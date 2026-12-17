import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { places } from '@/lib/db/schema'
import { HttpError, requireUser, route } from '@/lib/server/access'

export const GET = route(async (req: Request) => {
  const user = await requireUser()
  const zip = new URL(req.url).searchParams.get('zip')
  if (!zip || !/^\d{5}$/.test(zip)) throw new HttpError(400, 'Enter a 5-digit zip code.')
  const rows = await db
    .select()
    .from(places)
    .where(and(eq(places.userId, user.id), eq(places.zip, zip)))
    .orderBy(asc(places.name))
  return Response.json(rows)
})

const createSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(160),
  kind: z.enum(['business', 'complex']),
  address: z
    .string()
    .trim()
    .max(240)
    .nullish()
    .transform((v) => v || null),
  zip: z.string().regex(/^\d{5}$/).nullish(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})

export const POST = route(async (req: Request) => {
  const user = await requireUser()
  const parsed = createSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid place.')
  const d = parsed.data
  const [row] = await db
    .insert(places)
    .values({
      userId: user.id,
      name: d.name,
      kind: d.kind,
      address: d.address,
      zip: d.zip ?? null,
      lat: d.lat,
      lng: d.lng,
      category: 'custom',
    })
    .returning()
  return Response.json(row, { status: 201 })
})
