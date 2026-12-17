import { businessInput, createBusiness, listBusinesses } from '@/lib/biz-server'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export async function GET(req: Request) {
  try {
    const session = await requireEmployee()
    const businesses = await listBusinesses(new URL(req.url).searchParams, session)
    return Response.json({ businesses })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireEmployee()
    const parsed = businessInput.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid business')
    const result = await createBusiness(parsed.data, session)
    return Response.json(result, { status: result.duplicate ? 200 : 201 })
  } catch (err) {
    return handleError(err)
  }
}
