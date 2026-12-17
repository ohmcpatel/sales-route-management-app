import { z } from 'zod'
import { pool } from './db'
import {
  ATTITUDES,
  BUSINESS_STATUSES,
  INTEREST_LEVELS,
  PERSON_STATUSES,
  RELATIONS,
  STATUS_META,
  VISIT_OUTCOMES,
  YES_NO_UNKNOWN,
  dedupeKey,
} from './fieldtrack'
import { HttpError, type SessionInfo } from './session'

const LIST_COLUMNS = `
  b.id, b.name, b.address, b.city, b.zip, b.category, b.phone, b.lat, b.lng, b.status,
  b.do_not_return AS "doNotReturn", b.visit_count AS "visitCount", b.last_visited_at AS "lastVisitedAt",
  e.name AS "lastVisitedByName", b.next_follow_up_at AS "nextFollowUpAt",
  b.interest_level AS "interestLevel", b.manager_attitude AS "managerAttitude", b.last_outcome AS "lastOutcome",
  b.is_sample AS "isSample"`

export async function myZips(employeeId: string): Promise<string[]> {
  const { rows } = await pool.query(
    `SELECT DISTINCT unnest(t.zips) AS zip FROM sales_territories t
     JOIN territory_assignments a ON a.territory_id = t.id WHERE a.employee_id = $1`,
    [employeeId],
  )
  return rows.map((r) => r.zip)
}

export async function listBusinesses(params: URLSearchParams, session: SessionInfo) {
  const where: string[] = []
  const args: unknown[] = []
  const add = (sql: string, value: unknown) => {
    args.push(value)
    where.push(sql.replaceAll('?', `$${args.length}`))
  }
  const zips = params.get('zip')?.split(',').map((z) => z.trim()).filter((z) => /^\d{5}$/.test(z)) ?? []
  if (zips.length) add('b.zip = ANY(?)', zips)
  const territory = params.get('territory')
  if (territory === 'mine') {
    add('b.zip = ANY(?)', await myZips(session.employee.id))
  } else if (territory && /^[0-9a-f-]{36}$/.test(territory)) {
    add('b.zip = ANY((SELECT zips FROM sales_territories WHERE id = ?))', territory)
  }
  const statuses = params.get('status')?.split(',').filter((s) => (BUSINESS_STATUSES as readonly string[]).includes(s)) ?? []
  if (statuses.length) add('b.status = ANY(?)', statuses)
  const category = params.get('category')
  if (category) add('b.category ILIKE ?', `%${category}%`)
  const rep = params.get('rep')
  if (rep && /^[0-9a-f-]{36}$/.test(rep)) add('EXISTS (SELECT 1 FROM visits v WHERE v.business_id = b.id AND v.employee_id = ?)', rep)
  const q = params.get('q')?.trim().slice(0, 80)
  if (q) add(`(b.name ILIKE ? OR b.address ILIKE $${args.length + 1} OR b.city ILIKE $${args.length + 1} OR b.zip ILIKE $${args.length + 1})`, `%${q}%`)
  if (params.get('never') === '1') where.push('b.visit_count = 0')
  if (params.get('due') === '1') where.push(`b.next_follow_up_at IS NOT NULL AND b.next_follow_up_at < date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York' + interval '1 day'`)
  const attitude = params.get('attitude')
  if (attitude && (ATTITUDES as readonly string[]).includes(attitude)) add('b.manager_attitude = ?', attitude)
  const interest = params.get('interest')
  if (interest && (INTEREST_LEVELS as readonly string[]).includes(interest)) add('b.interest_level = ?', interest)
  const dnr = params.get('dnr')
  if (dnr === 'only') where.push('b.do_not_return')
  if (dnr === 'exclude') where.push('NOT b.do_not_return')
  const lastDays = Number(params.get('lastDays'))
  if (lastDays > 0 && lastDays <= 365) add(`b.last_visited_at >= now() - (? || ' days')::interval`, String(lastDays))
  const staleDays = Number(params.get('staleDays'))
  if (staleDays > 0 && staleDays <= 365) add(`(b.last_visited_at IS NULL OR b.last_visited_at < now() - (? || ' days')::interval)`, String(staleDays))
  if (params.get('sample') === 'exclude') where.push('NOT b.is_sample')

  const { rows } = await pool.query(
    `SELECT ${LIST_COLUMNS} FROM businesses b LEFT JOIN employees e ON e.id = b.last_visited_by
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY b.zip, b.name LIMIT 3000`,
    args,
  )
  return rows
}

export async function getProfile(id: string, session: SessionInfo) {
  const me = session.employee.id
  const isManager = session.employee.role === 'manager'
  const [biz, visitsRes, peopleRes, interRes, fuRes, histRes] = await Promise.all([
    pool.query(
      `SELECT b.*, e.name AS last_visited_by_name, c.name AS created_by_name
       FROM businesses b LEFT JOIN employees e ON e.id = b.last_visited_by LEFT JOIN employees c ON c.id = b.created_by
       WHERE b.id = $1`,
      [id],
    ),
    pool.query(
      `SELECT v.id, v.outcome, v.notes, v.emp_count AS "empCount", v.follow_up_at AS "followUpAt", v.visit_date AS "visitDate",
              v.visited_at AS "visitedAt", v.edited_at AS "editedAt", v.employee_id AS "employeeId", e.name AS "repName",
              ed.name AS "editedByName"
       FROM visits v JOIN employees e ON e.id = v.employee_id LEFT JOIN employees ed ON ed.id = v.edited_by
       WHERE v.business_id = $1 ORDER BY v.visited_at DESC`,
      [id],
    ),
    pool.query(
      `SELECT p.*, (p.created_by = $2 OR EXISTS (SELECT 1 FROM interactions i WHERE i.person_id = p.id AND i.employee_id = $2)) AS mine
       FROM people p WHERE p.business_id = $1 ORDER BY p.updated_at DESC`,
      [id, me],
    ),
    pool.query(
      `SELECT i.id, i.visit_id AS "visitId", i.person_id AS "personId", p.name AS "personName", i.status,
              i.interest_level AS "interestLevel", i.intro, i.notes, i.interacted_on AS "interactedOn", e.name AS "repName"
       FROM interactions i JOIN people p ON p.id = i.person_id JOIN employees e ON e.id = i.employee_id
       WHERE i.business_id = $1 ORDER BY i.created_at`,
      [id],
    ),
    pool.query(
      `SELECT f.id, f.due_at AS "dueAt", f.reason, f.status, f.person_id AS "personId", p.name AS "personName",
              e.name AS "repName", f.completed_at AS "completedAt"
       FROM follow_ups f JOIN employees e ON e.id = f.employee_id LEFT JOIN people p ON p.id = f.person_id
       WHERE f.business_id = $1 ORDER BY (f.status = 'open') DESC, f.due_at`,
      [id],
    ),
    pool.query(
      `SELECT h.id, h.from_status AS "fromStatus", h.to_status AS "toStatus", h.note, h.changed_at AS "changedAt", e.name AS "repName"
       FROM status_history h JOIN employees e ON e.id = h.employee_id WHERE h.business_id = $1 ORDER BY h.changed_at DESC LIMIT 50`,
      [id],
    ),
  ])
  const b = biz.rows[0]
  if (!b) throw new HttpError(404, 'Business not found')
  const interactionsByVisit = new Map<string, unknown[]>()
  for (const i of interRes.rows) {
    if (!i.visitId) continue
    const list = interactionsByVisit.get(i.visitId) ?? []
    list.push(i)
    interactionsByVisit.set(i.visitId, list)
  }
  return {
    business: {
      id: b.id,
      name: b.name,
      address: b.address,
      city: b.city,
      state: b.state,
      zip: b.zip,
      category: b.category,
      phone: b.phone,
      website: b.website,
      lat: b.lat,
      lng: b.lng,
      managerName: b.manager_name,
      managerTitle: b.manager_title,
      managerAttitude: b.manager_attitude,
      payrollOffered: b.payroll_offered,
      directDeposit: b.direct_deposit,
      empCount: b.emp_count,
      status: b.status,
      doNotReturn: b.do_not_return,
      interestLevel: b.interest_level,
      opportunity: b.opportunity,
      notes: b.notes,
      nextFollowUpAt: b.next_follow_up_at,
      visitCount: b.visit_count,
      lastVisitedAt: b.last_visited_at,
      lastVisitedByName: b.last_visited_by_name,
      lastOutcome: b.last_outcome,
      createdByName: b.created_by_name,
      isSample: b.is_sample,
    },
    visits: visitsRes.rows.map((v) => ({ ...v, people: interactionsByVisit.get(v.id) ?? [], canEdit: isManager || v.employeeId === me })),
    people: peopleRes.rows.map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      relation: p.relation,
      status: p.status,
      interestLevel: p.interest_level,
      wantsSignup: p.wants_signup,
      wantsFollowUp: p.wants_follow_up,
      followUpDate: p.follow_up_date,
      notes: p.notes,
      contactInfo: isManager || p.mine ? p.contact_info : p.contact_info ? 'hidden' : null,
      contactHidden: !(isManager || p.mine) && Boolean(p.contact_info),
      updatedAt: p.updated_at,
    })),
    followUps: fuRes.rows,
    history: histRes.rows,
  }
}

const opt = (max: number) => z.string().trim().max(max).optional().nullable()

export const personInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Each person needs a name or nickname').max(80),
  position: opt(80),
  relation: z.enum(RELATIONS).default('employee'),
  status: z.enum(PERSON_STATUSES).default('interested'),
  interestLevel: z.enum(INTEREST_LEVELS).default('unknown'),
  intro: z.boolean().default(false),
  wantsSignup: z.boolean().default(false),
  wantsFollowUp: z.boolean().default(false),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  contactInfo: opt(200),
  notes: opt(2000),
})

export const profileInput = z.object({
  managerName: opt(80),
  managerTitle: opt(80),
  managerAttitude: z.enum(ATTITUDES).optional(),
  payrollOffered: z.enum(YES_NO_UNKNOWN).optional(),
  directDeposit: z.enum(YES_NO_UNKNOWN).optional(),
  interestLevel: z.enum(INTEREST_LEVELS).optional(),
  opportunity: opt(500),
  empCount: opt(20),
})

export const visitInput = z.object({
  clientId: z.string().min(8).max(64),
  businessId: z.string().uuid(),
  outcome: z.enum(VISIT_OUTCOMES),
  notes: opt(4000),
  followUpAt: z.string().datetime({ offset: true }).optional().nullable(),
  visitedAt: z.string().datetime({ offset: true }).optional().nullable(),
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  profile: profileInput.optional(),
  people: z.array(personInput).max(25).default([]),
})

function clean(v: string | null | undefined) {
  const t = v?.trim()
  return t ? t : null
}

export async function logVisit(input: z.infer<typeof visitInput>, session: SessionInfo) {
  const me = session.employee.id
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const dup = await client.query('SELECT id FROM visits WHERE client_id = $1', [input.clientId])
    if (dup.rows[0]) {
      await client.query('ROLLBACK')
      return { visitId: dup.rows[0].id as string, duplicate: true }
    }
    const { rows } = await client.query('SELECT * FROM businesses WHERE id = $1 FOR UPDATE', [input.businessId])
    const biz = rows[0]
    if (!biz) throw new HttpError(404, 'Business not found')

    const visitedAt = input.visitedAt ? new Date(input.visitedAt) : new Date()
    if (visitedAt.getTime() > Date.now() + 5 * 60_000) throw new HttpError(400, 'Visit time is in the future')
    const followUpAt = input.followUpAt ? new Date(input.followUpAt) : null

    const visit = await client.query(
      `INSERT INTO visits (business_id, employee_id, outcome, notes, emp_count, follow_up_at, visit_date, visited_at, client_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [biz.id, me, input.outcome, clean(input.notes), clean(input.profile?.empCount), followUpAt, input.visitDate, visitedAt, input.clientId],
    )
    const visitId = visit.rows[0].id as string

    const dnr = biz.do_not_return || input.outcome === 'do_not_return'
    const nextStatus = dnr ? 'do_not_return' : input.outcome
    const p = input.profile ?? {}
    await client.query(
      `UPDATE businesses SET status = $2, do_not_return = $3, visit_count = visit_count + 1,
         last_visited_at = GREATEST(COALESCE(last_visited_at, $4), $4), last_visited_by = $5, last_outcome = $6,
         next_follow_up_at = CASE WHEN $7::timestamptz IS NOT NULL THEN $7::timestamptz
                                  WHEN $6 IN ('completed','not_interested','do_not_return') THEN NULL ELSE next_follow_up_at END,
         manager_name = COALESCE($8, manager_name), manager_title = COALESCE($9, manager_title),
         manager_attitude = COALESCE($10, manager_attitude), payroll_offered = COALESCE($11, payroll_offered),
         direct_deposit = COALESCE($12, direct_deposit), interest_level = COALESCE($13, interest_level),
         opportunity = COALESCE($14, opportunity), emp_count = COALESCE($15, emp_count), updated_at = now()
       WHERE id = $1`,
      [
        biz.id,
        nextStatus,
        dnr,
        visitedAt,
        me,
        input.outcome,
        followUpAt,
        clean(p.managerName),
        clean(p.managerTitle),
        p.managerAttitude && p.managerAttitude !== 'unknown' ? p.managerAttitude : null,
        p.payrollOffered && p.payrollOffered !== 'unknown' ? p.payrollOffered : null,
        p.directDeposit && p.directDeposit !== 'unknown' ? p.directDeposit : null,
        p.interestLevel && p.interestLevel !== 'unknown' ? p.interestLevel : null,
        clean(p.opportunity),
        clean(p.empCount),
      ],
    )
    if (biz.status !== nextStatus || input.outcome !== nextStatus) {
      await client.query(
        `INSERT INTO status_history (business_id, employee_id, visit_id, from_status, to_status, note) VALUES ($1,$2,$3,$4,$5,$6)`,
        [biz.id, me, visitId, biz.status, nextStatus, input.outcome !== nextStatus ? `Logged "${STATUS_META[input.outcome].label}" but business stays Do Not Return` : null],
      )
    }

    await client.query(
      `UPDATE follow_ups SET status = 'done', completed_at = now(), completed_by = $2
       WHERE business_id = $1 AND status = 'open' AND person_id IS NULL AND created_at < now()`,
      [biz.id, me],
    )
    if (followUpAt && !dnr) {
      await client.query(
        `INSERT INTO follow_ups (business_id, visit_id, employee_id, due_at, reason) VALUES ($1,$2,$3,$4,$5)`,
        [biz.id, visitId, me, followUpAt, STATUS_META[input.outcome].label],
      )
    }

    for (const person of input.people) {
      let personId = person.id
      if (personId) {
        const upd = await client.query(
          `UPDATE people SET name = $3, position = COALESCE($4, position), relation = $5, status = $6, interest_level = $7,
             wants_signup = $8, wants_follow_up = $9, follow_up_date = $10, contact_info = COALESCE($11, contact_info),
             notes = COALESCE($12, notes), updated_at = now()
           WHERE id = $1 AND business_id = $2 RETURNING id`,
          [personId, biz.id, person.name, clean(person.position), person.relation, person.status, person.interestLevel,
            person.wantsSignup, person.wantsFollowUp, person.followUpDate ?? null, clean(person.contactInfo), clean(person.notes)],
        )
        if (!upd.rows[0]) personId = undefined
      }
      if (!personId) {
        const ins = await client.query(
          `INSERT INTO people (business_id, name, position, relation, status, interest_level, wants_signup, wants_follow_up,
             follow_up_date, contact_info, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
          [biz.id, person.name, clean(person.position), person.relation, person.status, person.interestLevel, person.wantsSignup,
            person.wantsFollowUp, person.followUpDate ?? null, clean(person.contactInfo), clean(person.notes), me],
        )
        personId = ins.rows[0].id as string
      }
      await client.query(
        `INSERT INTO interactions (person_id, visit_id, business_id, employee_id, interacted_on, status, interest_level, intro, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [personId, visitId, biz.id, me, input.visitDate, person.status, person.interestLevel, person.intro, clean(person.notes)],
      )
      if (person.wantsFollowUp && person.followUpDate && !dnr) {
        await client.query(
          `INSERT INTO follow_ups (business_id, person_id, visit_id, employee_id, due_at, reason) VALUES ($1,$2,$3,$4,$5,$6)`,
          [biz.id, personId, visitId, me, new Date(`${person.followUpDate}T10:00:00-05:00`), `Follow up with ${person.name}`],
        )
      }
    }
    await client.query('COMMIT')
    return { visitId, duplicate: false }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

export const businessInput = z.object({
  name: z.string().trim().min(2, 'Business name is required').max(120),
  address: opt(200),
  city: opt(80),
  zip: z.string().trim().regex(/^\d{5}$/, 'ZIP must be 5 digits').optional().nullable(),
  category: opt(80),
  phone: opt(40),
  website: opt(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  osmId: z.string().max(40).optional().nullable(),
})

async function reverseGeocode(lat: number, lng: number) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`,
      { headers: { 'User-Agent': 'FieldTrackB2B/1.0' }, signal: AbortSignal.timeout(5000) },
    )
    if (!res.ok) return null
    const data = await res.json()
    const a = data.address ?? {}
    return {
      address: [a.house_number, a.road].filter(Boolean).join(' ') || null,
      city: a.city ?? a.town ?? a.village ?? a.hamlet ?? a.suburb ?? null,
      zip: typeof a.postcode === 'string' ? a.postcode.slice(0, 5) : null,
    }
  } catch {
    return null
  }
}

export async function findDuplicate(input: { name: string; address?: string | null; lat: number; lng: number; osmId?: string | null }) {
  const key = dedupeKey(input)
  const { rows } = await pool.query(
    `SELECT id, name, address FROM businesses
     WHERE dedupe_key = $1 OR ($2::text IS NOT NULL AND osm_id = $2)
        OR (lower(regexp_replace(name, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace($3, '[^a-zA-Z0-9]', '', 'g'))
            AND abs(lat - $4) < 0.0006 AND abs(lng - $5) < 0.0006)
     LIMIT 1`,
    [key, input.osmId ?? null, input.name, input.lat, input.lng],
  )
  return { key, existing: rows[0] ?? null }
}

export async function createBusiness(input: z.infer<typeof businessInput>, session: SessionInfo) {
  const { key, existing } = await findDuplicate(input)
  if (existing) return { id: existing.id as string, duplicate: true, existing }
  let { address, city, zip } = input
  if (!zip || !address) {
    const geo = await reverseGeocode(input.lat, input.lng)
    address = clean(address) ?? geo?.address ?? null
    city = clean(city) ?? geo?.city ?? null
    zip = zip ?? (geo?.zip && /^\d{5}$/.test(geo.zip) ? geo.zip : null)
  }
  const { rows } = await pool.query(
    `INSERT INTO businesses (name, address, city, zip, category, phone, website, lat, lng, osm_id, dedupe_key, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [input.name, clean(address), clean(city), zip, clean(input.category), clean(input.phone), clean(input.website), input.lat, input.lng,
      input.osmId ?? null, key, session.employee.id],
  )
  if (!rows[0]) {
    const again = await pool.query('SELECT id, name, address FROM businesses WHERE dedupe_key = $1', [key])
    return { id: again.rows[0].id as string, duplicate: true, existing: again.rows[0] }
  }
  return { id: rows[0].id as string, duplicate: false }
}
