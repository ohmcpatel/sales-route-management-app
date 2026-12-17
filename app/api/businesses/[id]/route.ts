import { z } from 'zod'
import { getProfile, profileInput } from '@/lib/biz-server'
import { pool } from '@/lib/db'
import { BUSINESS_STATUSES } from '@/lib/fieldtrack'
import { handleError, HttpError, requireEmployee } from '@/lib/session'

const uuid = z.string().uuid()

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireEmployee()
    const { id } = await params
    if (!uuid.safeParse(id).success) throw new HttpError(404, 'Business not found')
    return Response.json(await getProfile(id, session))
  } catch (err) {
    return handleError(err)
  }
}

const patchSchema = profileInput.extend({
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(200).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  website: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
  status: z.enum(BUSINESS_STATUSES).optional(),
  doNotReturn: z.boolean().optional(),
  statusNote: z.string().trim().max(300).optional(),
})

const COLUMN: Record<string, string> = {
  name: 'name', address: 'address', category: 'category', phone: 'phone', website: 'website', notes: 'notes',
  managerName: 'manager_name', managerTitle: 'manager_title', managerAttitude: 'manager_attitude',
  payrollOffered: 'payroll_offered', directDeposit: 'direct_deposit', interestLevel: 'interest_level',
  opportunity: 'opportunity', empCount: 'emp_count',
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireEmployee()
    const isManager = session.employee.role === 'manager'
    const { id } = await params
    if (!uuid.safeParse(id).success) throw new HttpError(404, 'Business not found')
    const parsed = patchSchema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid update')
    const data = parsed.data

    const { rows } = await pool.query('SELECT status, do_not_return FROM businesses WHERE id = $1', [id])
    const current = rows[0]
    if (!current) throw new HttpError(404, 'Business not found')

    const sets: string[] = []
    const args: unknown[] = [id]
    for (const [key, col] of Object.entries(COLUMN)) {
      const value = data[key as keyof typeof data]
      if (value === undefined) continue
      args.push(typeof value === 'string' && value === '' ? null : value)
      sets.push(`${col} = $${args.length}`)
    }

    let nextStatus = current.status as string
    let nextDnr = current.do_not_return as boolean
    if (data.doNotReturn === false && current.do_not_return) {
      if (!isManager) throw new HttpError(403, 'Only a manager can clear Do Not Return')
      nextDnr = false
      nextStatus = data.status && data.status !== 'do_not_return' ? data.status : 'follow_up'
    }
    if (data.doNotReturn === true || data.status === 'do_not_return') {
      nextDnr = true
      nextStatus = 'do_not_return'
    } else if (data.status && data.status !== current.status) {
      if (nextDnr) throw new HttpError(403, 'This business is marked Do Not Return. A manager must clear it first.')
      nextStatus = data.status
    }
    if (nextStatus !== current.status || nextDnr !== current.do_not_return) {
      args.push(nextStatus)
      sets.push(`status = $${args.length}`)
      args.push(nextDnr)
      sets.push(`do_not_return = $${args.length}`)
      await pool.query(
        'INSERT INTO status_history (business_id, employee_id, from_status, to_status, note) VALUES ($1,$2,$3,$4,$5)',
        [id, session.employee.id, current.status, nextStatus, data.statusNote || (nextDnr !== current.do_not_return && !nextDnr ? 'Do Not Return cleared by manager' : 'Status changed manually')],
      )
    }
    if (sets.length) await pool.query(`UPDATE businesses SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, args)
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
