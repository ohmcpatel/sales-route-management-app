import { z } from 'zod'
import { pool } from '@/lib/db'
import { handleError, HttpError, requireManager } from '@/lib/session'
import { territorySchema } from '../route'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireManager()
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Territory not found')
    const parsed = territorySchema.safeParse(await req.json())
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid territory')
    const { name, city, zips, notes, repIds } = parsed.data
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const upd = await client.query(
        'UPDATE sales_territories SET name=$2, city=$3, zips=$4, notes=$5, updated_at=now() WHERE id=$1 RETURNING id',
        [id, name, city || null, [...new Set(zips)], notes || null],
      )
      if (!upd.rows[0]) throw new HttpError(404, 'Territory not found')
      await client.query('DELETE FROM territory_assignments WHERE territory_id = $1 AND NOT (employee_id = ANY($2))', [id, repIds])
      for (const rep of repIds) {
        await client.query(
          'INSERT INTO territory_assignments (territory_id, employee_id, assigned_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [id, rep, session.employee.id],
        )
      }
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireManager()
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, 'Territory not found')
    await pool.query('DELETE FROM sales_territories WHERE id = $1', [id])
    return Response.json({ ok: true })
  } catch (err) {
    return handleError(err)
  }
}
