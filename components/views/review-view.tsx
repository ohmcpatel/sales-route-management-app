'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import useSWR from 'swr'
import { useRefreshField } from '@/components/field/log-dialog'
import { DateNav, Empty, PageHeader } from '@/components/field/widgets'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { api, fetcher, type DayData } from '@/lib/api'
import type { DayReport } from '@/lib/db/schema'
import { formatDuration, prettyDate, todayLocal } from '@/lib/stats'

export function ReviewView() {
  const [date, setDate] = useState(todayLocal)
  const { data } = useSWR<DayData>(`/api/day?date=${date}`, fetcher)
  const { data: history } = useSWR<DayReport[]>('/api/report', fetcher)

  return (
    <>
      <PageHeader title="End-of-day review" description="Close out the day: what worked, what to sharpen, and what tomorrow looks like.">
        <DateNav date={date} onChange={setDate} />
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {!data ? (
          <Skeleton className="h-96 rounded-xl" />
        ) : (
          <ReviewForm key={`${date}-${data.report?.updatedAt ?? 'new'}`} date={date} data={data} />
        )}

        <section aria-labelledby="history-heading" className="flex flex-col gap-3">
          <h2 id="history-heading" className="font-medium">
            Past reviews
          </h2>
          {!history ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : history.length === 0 ? (
            <Empty>Your saved reviews will show up here.</Empty>
          ) : (
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {history.map((r) => (
                <li key={r.reportDate}>
                  <button
                    type="button"
                    onClick={() => setDate(r.reportDate)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    aria-current={r.reportDate === date ? 'date' : undefined}
                  >
                    <span className="text-sm font-medium">{prettyDate(r.reportDate)}</span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {r.contacts} talked · {r.sales} sales · {r.loas} scans
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

function ReviewForm({ date, data }: { date: string; data: DayData }) {
  const [wentWell, setWentWell] = useState(data.report?.wentWell ?? '')
  const [improve, setImprove] = useState(data.report?.improve ?? '')
  const [goalsTomorrow, setGoalsTomorrow] = useState(data.report?.goalsTomorrow ?? '')
  const [saving, setSaving] = useState(false)
  const refresh = useRefreshField()
  const s = data.stats

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api('/api/report', { method: 'PUT', json: { date, wentWell, improve, goalsTomorrow } })
      refresh()
      toast.success('Review saved')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const summary = [
    { label: 'Talked to', value: `${s.contacts}/${data.goals.contactGoal}` },
    { label: 'Sales', value: `${s.sales}/${data.goals.salesGoal}` },
    { label: 'Scans', value: `${s.scans}/${data.goals.scanGoal}` },
    { label: 'Doors', value: s.doors },
    { label: 'Talk time', value: formatDuration(s.totalSeconds) },
  ]

  return (
    <form onSubmit={save} className="flex flex-col gap-6 rounded-xl border bg-card p-5 md:p-6">
      <dl className="grid grid-cols-3 gap-4 sm:grid-cols-5">
        {summary.map((i) => (
          <div key={i.label} className="flex flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="font-mono text-xl font-semibold tabular-nums">{i.value}</dd>
          </div>
        ))}
      </dl>

      <Field id="wentWell" label="What went well today?" value={wentWell} onChange={setWentWell} placeholder="Openers that landed, wins, good conversations..." />
      <Field id="improve" label="What could be better?" value={improve} onChange={setImprove} placeholder="Objections you struggled with, time spent, areas to skip..." />
      <Field id="goalsTomorrow" label="Goals for tomorrow" value={goalsTomorrow} onChange={setGoalsTomorrow} placeholder="Zip codes to hit, callbacks to make, numbers to beat..." />

      <div className="flex items-center justify-between gap-4 border-t pt-4">
        <p className="text-xs text-muted-foreground">
          {data.report ? `Last saved ${new Date(data.report.updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : 'Not saved yet'}
        </p>
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving...' : data.report ? 'Update review' : 'Save review'}
        </Button>
      </div>
    </form>
  )
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} rows={3} maxLength={4000} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  )
}
