import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { and, eq } from 'drizzle-orm'
import { db } from './db'
import { appSettings, employees, type Employee } from './db/schema'

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

const COOKIE = 'fr_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14
const MANAGER_TTL_MS = 1000 * 60 * 60 * 10

let cachedSecret: string | null = null

async function getSecret() {
  if (cachedSecret) return cachedSecret
  const fromEnv = process.env.SESSION_SECRET
  if (fromEnv && fromEnv.length >= 32) {
    cachedSecret = fromEnv
    return fromEnv
  }
  const candidate = randomBytes(48).toString('base64url')
  await db.insert(appSettings).values({ key: 'session_secret', value: candidate }).onConflictDoNothing()
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, 'session_secret'))
  cachedSecret = row.value
  return row.value
}

type Payload = { eid: string; exp: number; mgr?: number }

function sign(data: string, secret: string) {
  return createHmac('sha256', secret).update(data).digest('base64url')
}

async function encode(payload: Payload) {
  const secret = await getSecret()
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${body}.${sign(body, secret)}`
}

async function decode(token: string | undefined): Promise<Payload | null> {
  if (!token) return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const secret = await getSecret()
  const expected = Buffer.from(sign(body, secret))
  const actual = Buffer.from(sig)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as Payload
    if (payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

async function writeCookie(payload: Payload) {
  const jar = await cookies()
  jar.set(COOKIE, await encode(payload), {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  })
}

export async function startSession(employeeId: string) {
  await writeCookie({ eid: employeeId, exp: Date.now() + SESSION_TTL_MS })
}

export async function endSession() {
  const jar = await cookies()
  jar.set(COOKIE, '', { httpOnly: true, secure: true, sameSite: 'none', path: '/', maxAge: 0 })
}

export type SessionInfo = { employee: Employee; managerUnlocked: boolean }

export async function getSession(): Promise<SessionInfo | null> {
  const jar = await cookies()
  const payload = await decode(jar.get(COOKIE)?.value)
  if (!payload) return null
  const [employee] = await db
    .select()
    .from(employees)
    .where(and(eq(employees.id, payload.eid), eq(employees.active, true)))
  if (!employee) return null
  const managerUnlocked = employee.role === 'manager'
  return { employee, managerUnlocked }
}

export async function unlockManager(employeeId: string) {
  await writeCookie({
    eid: employeeId,
    exp: Date.now() + SESSION_TTL_MS,
    mgr: Date.now() + MANAGER_TTL_MS,
  })
}

export async function lockManager(employeeId: string) {
  await writeCookie({ eid: employeeId, exp: Date.now() + SESSION_TTL_MS })
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, 64)
  return `${salt.toString('hex')}:${key.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string) {
  const [saltHex, keyHex] = stored.split(':')
  if (!saltHex || !keyHex) return false
  const key = await scryptAsync(password, Buffer.from(saltHex, 'hex'), 64)
  const expected = Buffer.from(keyHex, 'hex')
  return key.length === expected.length && timingSafeEqual(key, expected)
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function requireEmployee() {
  const session = await getSession()
  if (!session) throw new HttpError(401, 'Not signed in')
  return session
}

export async function requireManager() {
  const session = await requireEmployee()
  if (!session.managerUnlocked) throw new HttpError(403, 'Manager access required')
  return session
}

export function handleError(err: unknown) {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status })
  }
  console.error('[fieldroute] unexpected error', err)
  const message = err instanceof Error ? err.message : 'Something went wrong'
  return Response.json({ error: message }, { status: 500 })
}
