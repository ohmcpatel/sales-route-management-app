import { resolveZip } from '@/lib/discovery'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export const maxDuration = 30

export async function GET(_req: Request, { params }: { params: Promise<{ zip: string }> }) {
  try {
    await requireEmployee()
    const { zip } = await params
    if (!/^\d{5}$/.test(zip)) throw new HttpError(400, 'ZIP must be 5 digits')
    const area = await resolveZip(zip)
    return Response.json(
      { zip, boundary: area.boundary, bbox: area.bbox, center: area.center },
      { headers: { 'Cache-Control': 'private, max-age=86400' } },
    )
  } catch (err) {
    return handleError(err)
  }
}
