'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher } from '@/lib/client'

type Territory = { id: string; name: string; city: string | null; zips: string[]; followUps?: number; reps?: { id: string; name: string }[] }
type Member = { id: string; name: string; role: string }

export function TerritoriesView({ isManager }: { isManager: boolean }) {
  const { data, mutate } = useSWR<{ territories: Territory[] }>('/api/sales-territories', fetcher)
  const { data: team } = useSWR<{ employees: Member[] }>(isManager ? '/api/employees' : null, fetcher)
  const [form, setForm] = useState({ name: '', city: '', zips: '' })
  const [repIds, setRepIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    const zips = form.zips.split(/[\s,]+/).filter(Boolean)
    setSaving(true)
    try {
      await api('/api/sales-territories', { method: 'POST', json: { name: form.name, city: form.city || null, zips, repIds } })
      toast.success('Territory created')
      setForm({ name: '', city: '', zips: '' })
      setRepIds([])
      mutate()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="flex flex-col gap-5 px-4 py-4">
      <h1 className="text-2xl font-semibold">Territories</h1>
      {!data ? <Skeleton className="h-32 w-full" /> : null}
      <ul className="flex flex-col gap-2">
        {data?.territories.map((t) => (
          <li key={t.id} className="flex flex-col gap-1 rounded-lg border bg-card p-3">
            <span className="font-semibold">{t.name}{t.city ? ` · ${t.city}` : ''}</span>
            <span className="font-mono text-xs">{t.zips.join(', ')}</span>
            <span className="text-xs text-muted-foreground">
              {t.reps?.length ? `Reps: ${t.reps.map((r) => r.name).join(', ')}` : 'No reps assigned'}
              {typeof t.followUps === 'number' ? ` · ${t.followUps} follow-ups` : ''}
            </span>
          </li>
        ))}
        {data && !data.territories.length ? <li className="text-sm text-muted-foreground">No territories yet.</li> : null}
      </ul>
      {isManager ? (
        <form onSubmit={create} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">New territory</h2>
          <Input aria-label="Territory name" placeholder="Name, e.g. Brandon East" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-11 text-base" required minLength={2} />
          <Input aria-label="City" placeholder="City (optional)" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="h-11 text-base" />
          <Input aria-label="ZIP codes" placeholder="ZIPs, e.g. 33578, 33511" inputMode="numeric" value={form.zips} onChange={(e) => setForm({ ...form, zips: e.target.value })} className="h-11 text-base" required />
          {team?.employees.length ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">Assign reps</legend>
              {team.employees.map((m) => (
                <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="size-5 accent-primary" checked={repIds.includes(m.id)} onChange={(e) => setRepIds((ids) => (e.target.checked ? [...ids, m.id] : ids.filter((x) => x !== m.id)))} />
                  {m.name}
                </label>
              ))}
            </fieldset>
          ) : null}
          <Button type="submit" className="h-12" disabled={saving}>{saving ? 'Saving...' : 'Create territory'}</Button>
        </form>
      ) : null}
    </main>
  )
}
