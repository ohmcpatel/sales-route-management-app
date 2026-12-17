'use client'

import Link from 'next/link'
import { useState } from 'react'
import { MapPin, Pause, Play, Plus, RotateCcw, Settings2, X } from 'lucide-react'
import { toast } from 'sonner'
import useSWR from 'swr'
import { useField } from '@/components/field/field-provider'
import { useRefreshField } from '@/components/field/log-dialog'
import { OutcomeBadge } from '@/components/field/log-table'
import { Empty, GoalTally, PageHeader } from '@/components/field/widgets'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher, type DayData, type Goals } from '@/lib/api'
import { LoaPanel } from '@/components/field/loa-panel'
import { STAGE_LABELS, stageIndex } from '@/lib/loa'
import { formatDuration, todayLocal } from '@/lib/stats'

export function TodayView({ userName }: { userName: string }) {
  const today = todayLocal()
  const { data, isLoading } = useSWR<DayData>(`/api/day?date=${today}`, fetcher)
  const { openLog } = useField()
  const [goalsOpen, setGoalsOpen] = useState(false)

  return (
    <>
      <PageHeader title={`Let's go, ${userName.split(' ')[0]}`} description="Every door is a rep. Log each one and watch the numbers move.">
        <Button variant="outline" onClick={() => setGoalsOpen(true)} disabled={!data}>
          <Settings2 />
          Daily goals
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-6">
        {isLoading || !data ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : (
          <GoalTally
            stats={data.stats}
            goals={data.goals}
            action={
              <Button onClick={() => openLog({ date: today })}>
                <Plus />
                Log a visit
              </Button>
            }
          />
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <TimerCard />
          <PlanCard data={data} />
        </div>

        <LoaPanel date={today} />

        <RecentLogs data={data} />
      </div>

      {data && <GoalsDialog open={goalsOpen} onOpenChange={setGoalsOpen} goals={data.goals} key={String(goalsOpen)} />}
    </>
  )
}

function TimerCard() {
  const { timer, openLog } = useField()
  return (
    <section aria-labelledby="timer-heading" className="flex flex-col gap-5 rounded-xl border bg-card p-5 md:p-6">
      <div className="flex items-center justify-between">
        <h2 id="timer-heading" className="font-medium">
          Visit timer
        </h2>
        <span className="text-xs text-muted-foreground">{timer.running ? 'Running' : timer.elapsed ? 'Paused' : 'Ready'}</span>
      </div>
      <p className="font-mono text-6xl font-semibold tracking-tight tabular-nums" aria-live="off">
        {formatDuration(timer.elapsed)}
      </p>
      <div className="flex flex-wrap gap-2">
        {timer.running ? (
          <Button variant="secondary" onClick={timer.pause}>
            <Pause />
            Pause
          </Button>
        ) : (
          <Button onClick={timer.start}>
            <Play />
            {timer.elapsed ? 'Resume' : 'Start visit'}
          </Button>
        )}
        <Button variant="outline" onClick={timer.reset} disabled={!timer.elapsed} aria-label="Reset timer">
          <RotateCcw />
        </Button>
        <Button variant="outline" className="ml-auto" onClick={() => openLog()} disabled={!timer.elapsed}>
          Log this visit
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Start when you walk in. The time is added to the visit when you log it.
      </p>
    </section>
  )
}

function PlanCard({ data }: { data?: DayData }) {
  const { openLog } = useField()
  const refresh = useRefreshField()
  const loggedPlaceIds = new Set(data?.logs.map((l) => l.placeId).filter(Boolean))

  async function remove(id: string) {
    try {
      await api(`/api/plan/${id}`, { method: 'DELETE' })
      refresh()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <section aria-labelledby="plan-heading" className="flex flex-col gap-4 rounded-xl border bg-card p-5 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 id="plan-heading" className="font-medium">
          {"Today's route"}
        </h2>
        <Link href="/app/map" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          <MapPin />
          Plan on map
        </Link>
      </div>
      {!data ? (
        <Skeleton className="h-32" />
      ) : data.stops.length === 0 ? (
        <Empty>
          No stops planned. Search a zip code on the <Link className="font-medium text-foreground underline" href="/app/map">map</Link> and add businesses to today.
        </Empty>
      ) : (
        <ol className="flex flex-col divide-y">
          {data.stops.map((s, i) => {
            const done = loggedPlaceIds.has(s.place.id)
            return (
              <li key={s.id} className="flex items-center gap-3 py-2.5">
                <span
                  className={
                    done
                      ? 'flex size-7 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs text-primary-foreground'
                      : 'flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs'
                  }
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={done ? 'truncate text-sm font-medium text-muted-foreground line-through' : 'truncate text-sm font-medium'}>
                    {s.place.name}
                  </p>
                  {s.place.address && <p className="truncate text-xs text-muted-foreground">{s.place.address}</p>}
                </div>
                <Button size="sm" variant={done ? 'ghost' : 'outline'} onClick={() => openLog({ placeId: s.place.id, placeName: s.place.name })}>
                  {done ? 'Log again' : 'Log'}
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(s.id)} aria-label={`Remove ${s.place.name} from today`}>
                  <X />
                </Button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function RecentLogs({ data }: { data?: DayData }) {
  if (!data || data.logs.length === 0) return null
  const recent = [...data.logs].slice(-5).reverse()
  return (
    <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="recent-heading" className="font-medium">
          Latest visits
        </h2>
        <Link href="/app/sheet" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          Open full sheet
        </Link>
      </div>
      <ul className="flex flex-col divide-y rounded-xl border bg-card">
        {recent.map((l) => (
          <li key={l.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{l.placeName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[l.contactName, l.contactRole].filter(Boolean).join(', ') || 'No contact recorded'}
              </p>
            </div>
            {stageIndex(l.stage) >= 2 && (
              <span className="text-xs font-medium text-muted-foreground">{STAGE_LABELS[l.stage as keyof typeof STAGE_LABELS]}</span>
            )}
            <OutcomeBadge outcome={l.outcome} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function GoalsDialog({ open, onOpenChange, goals }: { open: boolean; onOpenChange: (o: boolean) => void; goals: Goals }) {
  const [contactGoal, setContactGoal] = useState(String(goals.contactGoal))
  const [salesGoal, setSalesGoal] = useState(String(goals.salesGoal))
  const [scanGoal, setScanGoal] = useState(String(goals.scanGoal))
  const [saving, setSaving] = useState(false)
  const refresh = useRefreshField()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api('/api/me', { method: 'PATCH', json: { contactGoal: Number(contactGoal), salesGoal: Number(salesGoal), scanGoal: Number(scanGoal) },
      })
      refresh()
      toast.success('Goals updated')
      onOpenChange(false)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={save} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Daily goals</DialogTitle>
            <DialogDescription>Set the targets you track every day.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="contactGoal">Businesses to talk to</Label>
              <Input id="contactGoal" type="number" min={1} max={200} required value={contactGoal} onChange={(e) => setContactGoal(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="salesGoal">Sales</Label>
              <Input id="salesGoal" type="number" min={0} max={50} required value={salesGoal} onChange={(e) => setSalesGoal(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="scanGoal">Scans</Label>
              <Input id="scanGoal" type="number" min={0} max={100} required value={scanGoal} onChange={(e) => setScanGoal(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save goals'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
