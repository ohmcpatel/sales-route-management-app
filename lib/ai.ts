import { eq } from 'drizzle-orm'
import { db } from './db'
import { appSettings } from './db/schema'

export const QUALIFY_MODEL = 'deepseek/deepseek-v4-flash'
export const CHAT_MODEL = 'deepseek/deepseek-v4-flash'

export const DEFAULT_PROFILE = `We sell a consumer banking / payroll app (direct deposit, early pay, debit card) to the frontline hourly employees of local businesses. A rep walks in, introduces themselves to staff, presents, has them scan a QR code, download the app (DL) and switch direct deposit (DD).

QUALIFIED businesses have several hourly, on-site, customer-facing or shift workers that a rep can talk to in person during business hours:
- Auto service & tire shops (Mavis, Take 5, Valvoline, Tires Plus, independent repair), car washes, dealership service centers
- Quick-service & fast-casual restaurants, cafes, bakeries, dessert shops (e.g. Crumbl), pizza
- Grocery stores, supermarkets, convenience stores with staff, pharmacies, dollar stores
- Retail stores (apparel, home improvement, hardware, sporting goods, big box), salons and barbershops with multiple chairs
- Gyms, hotels/motels, warehouses, distribution, manufacturing, cleaning/janitorial, daycares, assisted living, urgent care front desks

NOT QUALIFIED:
- Places with no staff to approach: ATMs, vending, parking, parks, monuments, mailboxes, EV chargers, bus stops
- Residential, churches/places of worship, schools (K-12), government offices, post offices, police/fire stations
- Solo professional offices with 1-2 people (lawyers, accountants, insurance agents, real estate agents), banks and credit unions (competitors)
- Businesses that are permanently closed or purely online`

export async function getProfile() {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, 'business_profile'))
  return row?.value ?? DEFAULT_PROFILE
}

export async function saveProfile(value: string) {
  await db
    .insert(appSettings)
    .values({ key: 'business_profile', value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } })
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export async function openRouterChat(
  messages: ChatMessage[],
  opts: { json?: boolean; model?: string; temperature?: number } = {},
) {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) throw new Error('OPENROUTER_API_KEY is not configured')

  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'X-Title': 'FieldRoute',
        },
        body: JSON.stringify({
          model: opts.model ?? QUALIFY_MODEL,
          messages,
          temperature: opts.temperature ?? 0.2,
          ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(55_000),
      })
      if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 200)}`)
      const data = await res.json()
      const content: string = data?.choices?.[0]?.message?.content ?? ''
      if (!content) throw new Error('Empty AI response')
      return content
    } catch (err) {
      lastError = err
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    }
  }
  throw lastError
}

export function parseJsonLoose<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    return JSON.parse(cleaned.slice(start, end + 1)) as T
  }
}

export type QualifyInput = {
  id: string
  name: string
  category: string | null
  address: string | null
}

export type QualifyResult = { id: string; score: number; qualified: boolean; reason: string }

export async function qualifyBatch(profile: string, batch: QualifyInput[]): Promise<QualifyResult[]> {
  const list = batch.map((b, i) => ({
    i,
    name: b.name,
    type: b.category ?? 'unknown',
    address: b.address ?? '',
  }))

  const content = await openRouterChat(
    [
      {
        role: 'system',
        content: `You are a B2B field sales territory analyst. Decide whether each business is worth a door-to-door sales visit based on the team's ideal customer profile.

IDEAL CUSTOMER PROFILE:
${profile}

Rules:
- Use the business name, its OpenStreetMap type, and your knowledge of brands/chains.
- score 0-100 = how strong a fit it is. qualified = score >= 55.
- reason: max 12 words, concrete (e.g. "Tire shop, 6-10 hourly techs on shift"). ALWAYS write the reason in plain US English, never any other language.
- Return JSON: {"results":[{"i":0,"score":80,"qualified":true,"reason":"..."}]} with one entry for EVERY input i.`,
      },
      { role: 'user', content: JSON.stringify(list) },
    ],
    { json: true },
  )

  const parsed = parseJsonLoose<{ results?: { i: number; score: number; qualified?: boolean; reason?: string }[] }>(
    content,
  )
  const byIndex = new Map((parsed.results ?? []).map((r) => [Number(r.i), r]))

  return batch.map((b, i) => {
    const r = byIndex.get(i)
    const score = Math.max(0, Math.min(100, Math.round(Number(r?.score ?? 0))))
    return {
      id: b.id,
      score,
      qualified: r ? (r.qualified ?? score >= 55) && score >= 40 : false,
      reason: r?.reason?.slice(0, 160) ?? 'Not scored by AI',
    }
  })
}
