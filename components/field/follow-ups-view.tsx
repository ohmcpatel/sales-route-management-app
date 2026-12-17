'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Check, Navigation, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher } from '@/lib/client'
import { formatWhen, navUrls, refreshAll } from '@/lib/ft-client'
import { cn } from '@/lib/utils'

type FollowUp = {
  id: string
  dueAt: string
  reason: string | null
  personName: string | null
  personPosition: string | null
  businessId: string
  businessName: string
  address: string | null
  city: string | null
  zip: string | null
  lat: number
  lng: number
  doNotReturn: boolean
  repName: string
}

export function FollowUpsView({ isManager }: { isManager: boolean }) {
  const [scope, setScope] = useState<'mine' | 'team'>('mine')
  const key = `/api/follow-ups${scope === 'team' ? '?scope=team' : ''}`
  const { data, mutate, isLoading } = useSWR<{ followUps: FollowUp[] }>(key, fetcher)
  const list = data?.followUps ?? []
  const endOfToday = new Date()
  endOfToday.setHours(23, 59, 59, 999)
  const due = list.filter((f) => new Date(f.dueAt) <= endOfToday)
  const upcoming = list.filter((f) => new Date(f.dueAt) > endOfToday)

  async function act(id: string, action: 'done' | 'dismiss' | 'reschedule') {
    const dueAt = action === 'reschedule' ? (() => { const d = new Date(Date.now() + 86_400_000); d.setHours(10, 0, 0, 0); return d.toISOString() })() : undefined
    try {
      await api(`/api/follow-ups/${id}`, { method: 'PATCH', json: { action, dueAt } })
      toast.success(action === 'done' ? 'Marked done' : action === 'dismiss' ? 'Dismissed' : 'Moved to tomorrow 10 AM')
      mutate()
      refreshAll()
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  return (
    <main className="flex flex-col gap-5 px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Follow-ups</h1>
        {isManager ? (
          <div className="flex rounded-lg border p-1" role="group" aria-label="Whose follow-ups">
            {(['mine', 'team'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={scope === s} onClick={() => setScope(s)} className={cn('min-h-9 rounded-md px-3 text-sm font-medium capitalize', scope === s && 'bg-primary text-primary-foreground')}>
                {s}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {isLoading ? <Skeleton className="h-32 w-full" /> : null}
      <Group title={`Due today and overdue (${due.length})`} items={due} onAct={act} showRep={scope === 'team'} emphasize />
      <Group title={`Upcoming (${upcoming.length})`} items={upcoming} onAct={act} showRep={scope === 'team'} />
      {!isLoading && !list.length ? <p className="text-sm text-muted-foreground">Nothing scheduled. Follow-ups appear here when a visit outcome needs a return trip.</p> : null}
    </main>
  )
}

function Group({ title, items, onAct, showRep, emphasize }: { title: string; items: FollowUp[]; onAct: (id: string, a: 'done' | 'dismiss' | 'reschedule') => void; showRep: boolean; emphasize?: boolean }) {
  if (!items.length) return null
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h2 className={cn('text-sm font-semibold', emphasize && 'text-primary')}>{title}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((f) => {
          const overdue = new Date(f.dueAt) < new Date()
          return (
            <li key={f.id} className="flex flex-col gap-3 rounded-xl border bg-card p-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold">{f.businessName}</span>
                <span className="text-xs text-muted-foreground">{[f.address, f.zip].filter(Boolean).join(' · ')}</span>
                <span className={cn('text-sm font-medium', overdue ? 'text-destructive' : 'text-foreground')}>
                  {overdue ? 'Overdue · ' : ''}
                  {formatWhen(f.dueAt)}
                  {showRep ? ` · ${f.repName}` : ''}
                </span>
                {f.personName ? <span className="text-sm">With {f.personName}{f.personPosition ? `, ${f.personPosition}` : ''}</span> : null}
                {f.reason ? <span className="text-sm leading-relaxed text-muted-foreground">{f.reason}</span> : null}
              </div>
              <div className="grid grid-cols-4 gap-2">
                <Button className="h-11" onClick={() => onAct(f.id, 'done')} aria-label={`Mark ${f.businessName} done`}>
                  <Check aria-hidden />
                </Button>
                <Button variant="outline" className="h-11" onClick={() => onAct(f.id, 'reschedule')}>Tmrw</Button>
                <Button variant="outline" className="h-11" render={<a href={navUrls({ lat: f.lat, lng: f.lng, name: f.businessName, address: f.address }).apple} target="_blank" rel="noreferrer" aria-label={`Navigate to ${f.businessName}`} />}>
                  <Navigation aria-hidden />
                </Button>
                <Button variant="ghost" className="h-11" onClick={() => onAct(f.id, 'dismiss')} aria-label={`Dismiss follow-up for ${f.businessName}`}>
                  <X aria-hidden />
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
