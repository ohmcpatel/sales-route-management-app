import { z } from 'zod'
import { CHAT_MODEL, getProfile, openRouterChat, parseJsonLoose } from '@/lib/ai'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

export const maxDuration = 60

const schema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(30),
})

export async function POST(req: Request) {
  try {
    const { employee, managerUnlocked } = await requireEmployee()
    const parsed = schema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, 'Invalid message')

    const profile = await getProfile()
    const canEdit = managerUnlocked

    const system = `You are the qualification coach inside FieldRoute, a B2B door-to-door sales routing tool. You talk with ${employee.name}${canEdit ? ' (the sales manager)' : ' (a field rep)'}.

Your jobs:
1. Answer "is this business a good fit?" questions using the ideal customer profile below and your knowledge of brands, staffing levels and shift patterns.
2. Interview the user about what they sell and who buys it so the profile gets sharper (what product, who the buyer is, minimum headcount, which industries convert, which to avoid).
3. ${canEdit ? 'When the user describes a change to who is qualified, write a complete, improved profile.' : 'You cannot change the profile; suggest they ask their manager.'}

CURRENT IDEAL CUSTOMER PROFILE:
"""
${profile}
"""

Respond ONLY with JSON: {"reply": "conversational answer, short paragraphs or bullets, under 160 words", "proposedProfile": ${canEdit ? '"full rewritten profile text, or null if no change was discussed"' : 'null'}}`

    const content = await openRouterChat(
      [{ role: 'system', content: system }, ...parsed.data.messages.slice(-16)],
      { json: true, model: CHAT_MODEL, temperature: 0.4 },
    )

    let reply = content
    let proposedProfile: string | null = null
    try {
      const data = parseJsonLoose<{ reply?: string; proposedProfile?: string | null }>(content)
      reply = data.reply ?? content
      proposedProfile = canEdit && typeof data.proposedProfile === 'string' && data.proposedProfile.length > 40
        ? data.proposedProfile
        : null
    } catch {
      // Model ignored JSON mode; fall back to the raw text reply.
    }

    return Response.json({ reply, proposedProfile })
  } catch (err) {
    return handleError(err)
  }
}
