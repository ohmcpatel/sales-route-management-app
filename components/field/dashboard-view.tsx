'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher } from '@/lib/client'
import { STATUS_META, dateInTz, type BusinessStatus } from '@/lib/fieldtrack'

type Stats = {
  attempts: number
  businesses: number
  successful: number
  people: number
  followUpsDone: number
  newBusinesses: number
  week: number
  month: number
  followUpsDue: number
  goal: number
}
type Dash = {
  date: string
  stats: Stats
  outcomes: { outcome: BusinessStatus; n: number }[]
  team: (Stats & { id: string; name: string; role: string })[] | null
  zips: { zip: string; total: number; visited: number; completed: number; dnr: number; followUps: number }[] | null
}

export function DashboardView({ isManager }: { isManager: boolean }) {
  const [date, setDate] = useState(() => dateInTz(new Date()))
  const { data, mutate } = useSWR<Dash>(`/api/dashboard?date=${date}`, fetcher, { refreshInterval: 60_000 })

  return (
    <main className="flex flex-col gap-5 px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <Input type="date" aria-label="Day" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-11 w-40 text-base" />
      </div>
      {!data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <Progress stats={data.stats} />
          <dl className="grid grid-cols-2 gap-2">
            {(
              [
                ['Visit attempts', data.stats.attempts],
                ['Successful contacts', data.stats.successful],
                ['People spoken to', data.stats.people],
                ['Follow-ups due', data.stats.followUpsDue],
                ['Follow-ups done', data.stats.followUpsDone],
                ['New businesses', data.stats.newBusinesses],
                ['This week', data.stats.week],
                ['This month', data.stats.month],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex flex-col rounded-lg border bg-card p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {data.outcomes.length ? (
            <section className="flex flex-col gap-2" aria-labelledby="outcomes-h">
              <h2 id="outcomes-h" className="text-sm font-semibold">Last 7 days by outcome</h2>
              <ul className="flex flex-col gap-1.5">
                {data.outcomes.map((o) => (
                  <li key={o.outcome} className="flex items-center gap-2 text-sm">
                    <span aria-hidden className="size-3 rounded-full border border-foreground/30" style={{ background: STATUS_META[o.outcome]?.color }} />
                    <span className="flex-1">{STATUS_META[o.outcome]?.label ?? o.outcome}</span>
                    <span className="font-semibold tabular-nums">{o.n}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {isManager && data.team ? <TeamTable team={data.team} date={date} onChanged={() => mutate()} /> : null}
          {isManager && data.zips?.length ? (
            <section className="flex flex-col gap-2" aria-labelledby="zips-h">
              <h2 id="zips-h" className="text-sm font-semibold">ZIP coverage</h2>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted text-left text-xs">
                    <tr>
                      <th className="p-2">ZIP</th>
                      <th className="p-2">Visited</th>
                      <th className="p-2">Done</th>
                      <th className="p-2">F/U</th>
                      <th className="p-2">DNR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.zips.map((z) => (
                      <tr key={z.zip} className="border-t">
                        <td className="p-2 font-mono">{z.zip}</td>
                        <td className="p-2 tabular-nums">{z.visited}/{z.total} ({z.total ? Math.round((z.visited / z.total) * 100) : 0}%)</td>
                        <td className="p-2 tabular-nums">{z.completed}</td>
                        <td className="p-2 tabular-nums">{z.followUps}</td>
                        <td className="p-2 tabular-nums">{z.dnr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </>
      )}
    </main>
  )
}

function Progress({ stats }: { stats: Stats }) {
  const pct = Math.min(100, Math.round((stats.businesses / Math.max(1, stats.goal)) * 100))
  const left = Math.max(0, stats.goal - stats.businesses)
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4" aria-labelledby="goal-h">
      <h2 id="goal-h" className="text-sm text-muted-foreground">Businesses visited today</h2>
      <p className="text-4xl font-semibold tabular-nums">
        {stats.businesses}
        <span className="text-xl text-muted-foreground"> / {stats.goal}</span>
      </p>
      <div className="h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily goal progress">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm">{left ? `${left} more to hit today's goal` : 'Goal reached'}</p>
    </section>
  )
}

function TeamTable({ team, date, onChanged }: { team: NonNullable<Dash['team']>; date: string; onChanged: () => void }) {
  async function setGoal(employeeId: string, name: string, current: number) {
    const raw = window.prompt(`Daily goal for ${name} starting ${date}`, String(current))
    if (!raw) return
    const goal = Number(raw)
    if (!Number.isInteger(goal) || goal < 1 || goal > 1000) return toast.error('Goal must be a whole number from 1 to 1000')
    try {
      await api('/api/goals', { method: 'POST', json: { employeeId, goal, effectiveDate: date } })
      toast.success('Goal saved. Earlier days keep their old goal.')
      onChanged()
    } catch (err) {
      toast.error((err as Error).message)
    }
  }
  return (
    <section className="flex flex-col gap-2" aria-labelledby="team-h">
      <h2 id="team-h" className="text-sm font-semibold">Team today</h2>
      <ul className="flex flex-col gap-2">
        {team.map((r) => (
          <li key={r.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{r.name}</span>
              <span className="text-xs text-muted-foreground">
                {r.attempts} attempts · {r.people} people · {r.followUpsDue} due
              </span>
            </div>
            <span className="font-semibold tabular-nums">{r.businesses}/{r.goal}</span>
            <Button variant="outline" size="sm" className="h-10" onClick={() => setGoal(r.id, r.name, r.goal)}>Goal</Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
