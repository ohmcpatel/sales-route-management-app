import { formatSheetDate, type DayResponse } from '@/lib/client'
import { buildSheetRows, SHEET_COLUMNS } from '@/lib/sheet'

const cell = 'border border-foreground/40 px-1.5 py-1 align-middle'

/** Pixel-faithful copy of the paper "Current B2B Tracking Sheet". */
export function TrackingSheet({ day }: { day: DayResponse }) {
  const rows = buildSheetRows(day.visits)
  const goal = Math.min(day.employee.dailyGoal, 10)
  const t = day.totals

  return (
    <div className="overflow-x-auto rounded-lg border bg-card p-3 text-card-foreground print:overflow-visible print:rounded-none print:border-0 print:p-0">
      <table className="w-full min-w-[960px] border-collapse text-[11px] leading-tight print:min-w-0">
        <caption className="sr-only">Daily B2B tracking sheet for {day.employee.name}</caption>
        <thead>
          <tr>
            <th colSpan={14} className={`${cell} py-1 text-center text-xs font-semibold`}>
              Current B2B Tracking Sheet
            </th>
          </tr>
          <tr>
            <td colSpan={3} className={cell}>
              <span className="font-semibold">Rep Name: </span>
              <span className="text-primary">{day.employee.name}</span>
            </td>
            <td colSpan={3} className={cell}>
              <span className="font-semibold">ID Badge: </span>
              <span className="font-mono text-primary">{day.employee.badgeId ?? ''}</span>
            </td>
            <td colSpan={4} className={cell}>
              <span className="font-semibold">Zip Code: </span>
              <span className="font-mono text-primary">{day.zips.join(', ')}</span>
            </td>
            <td colSpan={4} className={cell}>
              <span className="font-semibold">Date: </span>
              <span className="text-primary">{formatSheetDate(day.date)}</span>
            </td>
          </tr>
          <tr>
            <td colSpan={3} className={cell}>
              <span className="font-semibold">Daily Sales Goal: </span>
              {Array.from({ length: 10 }, (_, i) => (
                <span
                  key={i}
                  className={i + 1 === goal ? 'mx-px rounded-full border border-primary px-1 font-semibold text-primary' : 'mx-px'}
                >
                  {i === 9 ? '10+' : i + 1}
                </span>
              ))}
            </td>
            <td colSpan={3} className={cell}>
              <span className="font-semibold">Law of Averages- Businesses: </span>
              <span className="font-mono text-primary">{t.businesses}</span>
            </td>
            <td colSpan={2} className={cell}>Intros: <span className="font-mono text-primary">{t.intro}</span></td>
            <td colSpan={2} className={cell}>Pres: <span className="font-mono text-primary">{t.pres}</span></td>
            <td className={cell}>Scan: <span className="font-mono text-primary">{t.scan}</span></td>
            <td className={cell}>DL: <span className="font-mono text-primary">{t.dl}</span></td>
            <td colSpan={2} className={cell}>DD: <span className="font-mono text-primary">{t.dd}</span></td>
          </tr>
          <tr>
            <th scope="col" className={`${cell} w-6`}>
              <span className="sr-only">Row</span>
            </th>
            {SHEET_COLUMNS.map((c) => (
              <th key={c} scope="col" className={`${cell} text-center font-semibold`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="h-7">
              <td className={`${cell} text-center text-muted-foreground`}>{i + 1}</td>
              <td className={`${cell} font-medium text-primary`}>{r.company}</td>
              <td className={`${cell} text-primary`}>{r.address}</td>
              <td className={`${cell} text-center font-mono text-primary`}>{r.emp}</td>
              <td className={`${cell} text-primary`}>{r.managerOwner}</td>
              <td className={`${cell} text-primary`}>{r.customer}</td>
              {(['intro', 'pres', 'scan', 'dl', 'dd', 'cbfb'] as const).map((k) => (
                <td key={k} className={`${cell} text-center font-semibold text-todo`}>
                  {r[k] ? '/' : ''}
                  {r[k] && <span className="sr-only">yes</span>}
                </td>
              ))}
              <td className={`${cell} text-primary`}>{r.payroll}</td>
              <td className={`${cell} min-w-56 text-primary`}>{r.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
