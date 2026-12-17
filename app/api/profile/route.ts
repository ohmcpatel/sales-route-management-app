import { z } from 'zod'
import { getProfile, saveProfile } from '@/lib/ai'
import { handleError, HttpError, requireEmployee, requireManager } from '@/lib/session'

export async function GET() {
  try {
    await requireEmployee()
    return Response.json({ profile: await getProfile() })
  } catch (err) {
    return handleError(err)
  }
}

export async function PUT(req: Request) {
  try {
    await requireManager()
    const parsed = z.object({ profile: z.string().trim().min(20).max(6000) }).safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Profile must be 20-6000 characters')
    await saveProfile(parsed.data.profile)
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
