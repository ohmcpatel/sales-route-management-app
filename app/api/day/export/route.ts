import ExcelJS from 'exceljs'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { employees, stops, territories } from '@/lib/db/schema'
import { isValidDate, resolveEmployeeScope } from '@/lib/scope'
import { handleError, HttpError } from '@/lib/session'
import { buildSheetRows, formatSheetDateServer, SHEET_COLUMNS } from '@/lib/sheet'
import { addStopToTotals, emptyTotals } from '@/lib/stats'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const date = url.searchParams.get('date')
    if (!isValidDate(date)) throw new HttpError(400, 'Invalid date')
    const { employeeId } = await resolveEmployeeScope(url.searchParams.get('employeeId'))

    const [employee] = await db.select().from(employees).where(eq(employees.id, employeeId))
    if (!employee) throw new HttpError(404, 'Employee not found')

    const rows = await db
      .select()
      .from(stops)
      .where(and(eq(stops.employeeId, employeeId), eq(stops.visitDate, date), inArray(stops.status, ['completed', 'skipped'])))
      .orderBy(asc(stops.visitedAt))

    const totals = emptyTotals()
    for (const r of rows) addStopToTotals(totals, r)
    const visits = rows.filter((r) => r.status === 'completed')
    const territoryIds = [...new Set(rows.map((r) => r.territoryId))]
    const zips = territoryIds.length
      ? (await db.select({ zip: territories.zip }).from(territories).where(inArray(territories.id, territoryIds))).map((t) => t.zip)
      : []

    const wb = new ExcelJS.Workbook()
    wb.creator = 'FieldRoute'
    const ws = wb.addWorksheet('B2B Tracking Sheet', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0, footer: 0 } },
    })

    // Column A = row number, then the 13 sheet columns.
    ws.columns = [
      { width: 4 }, { width: 20 }, { width: 22 }, { width: 10 }, { width: 11 }, { width: 14 },
      { width: 7 }, { width: 7 }, { width: 7 }, { width: 7 }, { width: 7 }, { width: 8 }, { width: 10 }, { width: 38 },
    ]
    const thin = { style: 'thin' as const, color: { argb: 'FF6B7280' } }
    const border = { top: thin, left: thin, bottom: thin, right: thin }
    const lastCol = 14

    ws.mergeCells(1, 1, 1, lastCol)
    const title = ws.getCell(1, 1)
    title.value = 'Current B2B Tracking Sheet'
    title.font = { bold: true, size: 12 }
    title.alignment = { horizontal: 'center' }

    const goal = employee.dailyGoal
    const goalText = Array.from({ length: 10 }, (_, i) => (i === 9 ? '10+' : String(i + 1)))
      .map((n, i) => (i + 1 === Math.min(goal, 10) ? `[${n}]` : n))
      .join(' ')

    ws.getRow(2).values = ['', `Rep Name: ${employee.name}`, '', '', `ID Badge: ${employee.badgeId ?? ''}`, '', '', `Zip Code: ${[...new Set(zips)].join(', ')}`, '', '', '', `Date: ${formatSheetDateServer(date)}`]
    ws.mergeCells(2, 2, 2, 4)
    ws.mergeCells(2, 5, 2, 7)
    ws.mergeCells(2, 8, 2, 11)
    ws.mergeCells(2, 12, 2, 14)
    ws.getRow(3).values = ['', `Daily Sales Goal: ${goalText}`, '', `Law of Averages- Businesses: ${totals.businesses}`, '', '', `Intros: ${totals.intro}`, '', `Pres: ${totals.pres}`, '', `Scan: ${totals.scan}`, `DL: ${totals.dl}`, '', `DD: ${totals.dd}`]
    ws.mergeCells(3, 2, 3, 3)
    ws.mergeCells(3, 4, 3, 6)
    for (const r of [2, 3]) ws.getRow(r).font = { size: 9, bold: false }

    const header = ws.getRow(4)
    header.values = ['', ...SHEET_COLUMNS]
    header.font = { bold: true, size: 9 }
    header.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    header.height = 28

    const sheetRows = buildSheetRows(visits)
    sheetRows.forEach((r, i) => {
      const row = ws.getRow(5 + i)
      const mark = (b: boolean) => (b ? '/' : '')
      row.values = [
        i + 1, r.company, r.address, r.emp, r.managerOwner, r.customer,
        mark(r.intro), mark(r.pres), mark(r.scan), mark(r.dl), mark(r.dd), mark(r.cbfb), r.payroll, r.notes,
      ]
      row.height = 22
      row.font = { size: 10 }
      row.alignment = { vertical: 'middle', wrapText: true }
      for (let c = 7; c <= 12; c++) row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' }
      row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }
    })

    for (let r = 1; r <= 4 + sheetRows.length; r++) {
      for (let c = 1; c <= lastCol; c++) ws.getCell(r, c).border = border
    }

    const buffer = await wb.xlsx.writeBuffer()
    const safeName = employee.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
    return new Response(buffer as ArrayBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="B2B-Tracking-${safeName}-${date}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    return handleError(err)
  }
}
