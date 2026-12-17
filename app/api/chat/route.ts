import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { fieldLogs } from '@/lib/db/schema'
import { DATE_RE, getGoals, HttpError, requireUser, route } from '@/lib/server/access'
import { computeStats } from '@/lib/stats'

export const maxDuration = 30

const COACH = `You are Rally, an upbeat, experienced B2B door-to-door sales coach talking to a field sales rep in the middle of their day.

How you help:
- Lead with warmth. Rejection is part of the job; normalize it and remind them that every "no" is data and gets them closer to a "yes".
- Then get practical: give 1-3 concrete, specific tactics (an opener line, an objection reframe, a way to reach the decision maker, a reset routine between doors).
- When they share an objection, give a short word-for-word response they can try at the next door.
- Keep replies short and skimmable (under ~150 words unless asked for more). Use plain language, no corporate jargon.
- Reference their numbers for today when helpful, framing progress positively.
- Never shame or guilt them. If they sound burnt out, suggest a short break, water, and a reset.
- Stay focused on sales, motivation and field work. Politely steer back if asked about unrelated topics.`

export const POST = route(async (req: Request) => {
  const me = await requireUser()
  const body = await req.json().catch(() => null)
  const messages: UIMessage[] = Array.isArray(body?.messages) ? body.messages.slice(-30) : []
  if (messages.length === 0) throw new HttpError(400, 'Say something to your coach.')
  const date = typeof body?.date === 'string' && DATE_RE.test(body.date) ? body.date : null

  let context = ''
  if (date) {
    const [logs, goals] = await Promise.all([
      db
        .select()
        .from(fieldLogs)
        .where(and(eq(fieldLogs.userId, me.id), eq(fieldLogs.logDate, date))),
      getGoals(me.id),
    ])
    const s = computeStats(logs)
    context = `\n\nRep: ${me.name}. Today so far: ${s.contacts}/${goals.contactGoal} businesses talked to, ${s.sales}/${goals.salesGoal} sales, ${s.scans}/${goals.scanGoal} scans, ${s.doors} doors walked. Funnel: ${s.funnel.visited} businesses, ${s.funnel.intro} intros, ${s.funnel.presentation} presentations, ${s.funnel.scan} scans, ${s.funnel.download} downloads, ${s.funnel.direct_deposit} direct deposits.`
  }

  const result = streamText({
    model: 'anthropic/claude-haiku-5.5',
    instructions: COACH + context,
    messages: await convertToModelMessages(messages),
  })

  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })
})
