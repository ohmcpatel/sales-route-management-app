import { parseSearch, searchBusinesses } from '@/lib/search'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export const maxDuration = 120

export async function GET(req: Request) {
  try {
    await requireEmployee()
    const q = new URL(req.url).searchParams.get('q')?.slice(0, 120) ?? ''
    const parsed = parseSearch(q)
    if (!parsed) throw new HttpError(400, 'Include a 5-digit zip code, like "gas station in 33578"')
    const results = await searchBusinesses(parsed)
    return Response.json({ zip: parsed.zip, label: parsed.label, results })
  } catch (err) {
    return handleError(err)
  }
}
