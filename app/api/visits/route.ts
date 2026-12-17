import { logVisit, visitInput } from '@/lib/biz-server'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export async function POST(req: Request) {
  try {
    const session = await requireEmployee()
    const parsed = visitInput.safeParse(await req.json())
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      throw new HttpError(400, issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid visit')
    }
    const result = await logVisit(parsed.data, session)
    return Response.json(result, { status: result.duplicate ? 200 : 201 })
  } catch (err) {
    return handleError(err)
  }
}
