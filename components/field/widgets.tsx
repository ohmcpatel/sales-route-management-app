'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Goals } from '@/lib/api'
import { formatDuration, prettyDate, shiftDate, todayLocal, type DayStats } from '@/lib/stats'
import { cn } from '@/lib/utils'

export function DateNav({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const today = todayLocal()
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" onClick={() => onChange(shiftDate(date, -1))} aria-label="Previous day">
        <ChevronLeft />
      </Button>
      <span className="min-w-32 text-center text-sm font-medium">{date === today ? 'Today' : prettyDate(date)}</span>
      <Button
        variant="outline"
        size="icon"
        onClick={() => onChange(shiftDate(date, 1))}
        disabled={date >= shiftDate(today, 7)}
        aria-label="Next day"
      >
        <ChevronRight />
      </Button>
      {date !== today && (
        <Button variant="ghost" size="sm" onClick={() => onChange(today)}>
          Jump to today
        </Button>
      )}
    </div>
  )
}

function Tally({ label, value, goal, tone }: { label: string; value: number; goal: number; tone: 'primary' | 'sale' }) {
  const pct = goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0
  const hit = goal > 0 && value >= goal
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {hit && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              tone === 'sale' ? 'bg-sale text-sale-foreground' : 'bg-primary text-primary-foreground',
            )}
          >
            Goal hit
          </span>
        )}
      </div>
      <p className="font-mono text-5xl font-semibold tracking-tight tabular-nums md:text-6xl">
        {value}
        <span className="text-2xl text-muted-foreground md:text-3xl">/{goal}</span>
      </p>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={`${label} progress`}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={goal}
      >
        <div
          className={cn('h-full rounded-full transition-all', tone === 'sale' ? 'bg-sale' : 'bg-primary')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export function GoalTally({ stats, goals, action }: { stats: DayStats; goals: Goals; action?: React.ReactNode }) {
  return (
    <section aria-label="Daily goals" className="flex flex-col gap-6 rounded-xl border bg-card p-5 md:p-6">
      <div className="flex flex-col gap-8 sm:flex-row">
        <Tally label="Businesses talked to" value={stats.contacts} goal={goals.contactGoal} tone="primary" />
        <Tally label="Scans" value={stats.scans} goal={goals.scanGoal} tone="primary" />
        <Tally label="Sales" value={stats.sales} goal={goals.salesGoal} tone="sale" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
        <StatRow stats={stats} />
        {action}
      </div>
    </section>
  )
}

export function StatRow({ stats }: { stats: DayStats }) {
  const items = [
    { label: 'Doors', value: stats.doors },
    { label: 'Callbacks', value: stats.callbacks },
    { label: 'Talk time', value: formatDuration(stats.totalSeconds) },
    { label: 'Close rate', value: `${Math.round(stats.closeRate * 100)}%` },
  ]
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {items.map((i) => (
        <div key={i.label} className="flex items-baseline gap-2">
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="font-mono text-sm font-medium tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>}
      </div>
      {children}
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed bg-card/50 px-4 py-10 text-center text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  )
}
