'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import useSWR from 'swr'
import { ChevronRight, Lock, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { AddEmployeeDialog } from '@/components/login/add-employee-dialog'
import { RouteProgress } from '@/components/route/route-progress'
import { api, fetcher, localToday, progressColor } from '@/lib/client'
import type { DayTotals } from '@/lib/stats'
import { cn } from '@/lib/utils'

type Member = {
  id: string
  name: string
  role: string
  badgeId: string | null
  dailyGoal: number
  today: DayTotals
  lastActive: string | null
  route: { id: string; zip: string; status: string; total: number; done: number; completed: number } | null
  week: (DayTotals & { date: string })[]
}
type Overview = { date: string; weekDates: string[]; members: Member[] }

function WeekBars({ week, goal }: { week: Member['week']; goal: number }) {
  const max = Math.max(goal, ...week.map((d) => d.businesses), 1)
  return (
    <div className="flex h-10 items-end gap-1" aria-label="Businesses visited over the last 7 days">
      {week.map((d) => (
        <div key={d.date} className="flex h-full flex-1 flex-col justify-end" title={`${d.date}: ${d.businesses}`}>
          <div
            className="w-full rounded-sm"
            style={{
              height: `${Math.max((d.businesses / max) * 100, 6)}%`,
              background: d.businesses ? progressColor(Math.min(d.businesses / goal, 1)) : 'var(--muted)',
            }}
          />
        </div>
      ))}
    </div>
  )
}

export function ManagerDashboard() {
  const router = useRouter()
  const [date, setDate] = useState(localToday())
  const { data, isLoading, mutate } = useSWR<Overview>(`/api/manager/overview?date=${date}`, fetcher, {
    refreshInterval: 30_000,
  })

  const members = data?.members ?? []
  const totals = members.reduce(
    (acc, m) => ({
      businesses: acc.businesses + m.today.businesses,
      intro: acc.intro + m.today.intro,
      pres: acc.pres + m.today.pres,
      dd: acc.dd + m.today.dd,
    }),
    { businesses: 0, intro: 0, pres: 0, dd: 0 },
  )

  async function lock() {
    await api('/api/manager/unlock', { method: 'DELETE' }).catch(() => null)
    router.refresh()
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
          <p className="text-sm text-muted-foreground">Live field activity. Refreshes every 30 seconds.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mgr-date" className="sr-only">Date</Label>
            <Input id="mgr-date" type="date" value={date} max={localToday()} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-44 font-mono" />
          </div>
          <AddEmployeeDialog
            onCreated={() => mutate()}
            trigger={
              <Button>
                <UserPlus aria-hidden /> Add employee
              </Button>
            }
          />
          <Button variant="ghost" size="icon" onClick={lock} aria-label="Lock manager dashboard">
            <Lock aria-hidden />
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4">
        {(
          [
            ['Businesses visited', totals.businesses],
            ['Intros', totals.intro],
            ['Presentations', totals.pres],
            ['Direct deposits', totals.dd],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1 bg-card px-4 py-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-mono text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-60" />)}
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {members.map((m) => {
            const goalPct = Math.min(m.today.businesses / m.dailyGoal, 1)
            return (
              <li key={m.id}>
                <Link
                  href={`/app/manager/${m.id}?date=${date}`}
                  className="group flex h-full flex-col gap-4 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-2 truncate font-medium">
                        {m.name}
                        {m.role === 'manager' && (
                          <span className="rounded-sm bg-accent px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-accent-foreground">Lead</span>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m.badgeId ? `${m.badgeId} · ` : ''}
                        {m.lastActive
                          ? `Last stop ${new Date(m.lastActive).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                          : 'No stops logged'}
                      </span>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div className="flex flex-col">
                      <span className="font-mono text-3xl font-semibold tabular-nums" style={{ color: progressColor(goalPct) }}>
                        {m.today.businesses}
                      </span>
                      <span className="text-xs text-muted-foreground">of {m.dailyGoal} business goal</span>
                    </div>
                    <div className="w-32">
                      <WeekBars week={m.week} goal={m.dailyGoal} />
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1 text-center">
                    {(['intro', 'pres', 'scan', 'dl', 'dd'] as const).map((k) => (
                      <div key={k} className="flex flex-col rounded-md bg-muted/60 py-1.5">
                        <span className="font-mono text-sm font-semibold tabular-nums">{m.today[k]}</span>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{k}</span>
                      </div>
                    ))}
                  </div>

                  <div className={cn('flex flex-col gap-1.5 border-t pt-3', !m.route && 'text-muted-foreground')}>
                    {m.route ? (
                      <>
                        <span className="flex justify-between text-xs">
                          <span>
                            Zip <span className="font-mono font-medium">{m.route.zip}</span>
                            {m.route.status === 'qualifying' && ' · qualifying'}
                          </span>
                          <span className="text-muted-foreground">{m.route.completed} visited</span>
                        </span>
                        <RouteProgress done={m.route.done} total={m.route.total} />
                      </>
                    ) : (
                      <span className="text-xs">No open zip</span>
                    )}
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
