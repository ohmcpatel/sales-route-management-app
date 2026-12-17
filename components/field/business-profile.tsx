'use client'

import useSWR from 'swr'
import { AlertTriangle, Navigation, Phone, ShieldOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher } from '@/lib/client'
import { ATTITUDE_LABEL, PERSON_STATUS_LABEL, STATUS_META, type BusinessStatus } from '@/lib/fieldtrack'
import { formatDay, formatWhen, navUrls, refreshAll, type Profile } from '@/lib/ft-client'

export function StatusBadge({ status }: { status: BusinessStatus }) {
  const meta = STATUS_META[status]
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold">
      <span aria-hidden className="size-2.5 rounded-full border border-foreground/30" style={{ background: meta.color }} />
      {meta.label}
    </span>
  )
}

function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  )
}

export function BusinessProfile({ id, isManager, onLogVisit }: { id: string; isManager: boolean; onLogVisit: () => void }) {
  const { data, mutate } = useSWR<Profile>(`/api/businesses/${id}`, fetcher)

  if (!data) {
    return (
      <div className="flex flex-col gap-3" aria-busy>
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }
  const b = data.business
  const nav = navUrls(b)

  async function clearDnr() {
    try {
      await api(`/api/businesses/${id}`, { method: 'PATCH', json: { doNotReturn: false } })
      toast.success('Do Not Return removed')
      mutate()
      refreshAll()
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-6">
      {b.doNotReturn ? (
        <div className="flex flex-col gap-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            Do Not Return. Excluded from recommended visits.
          </p>
          {isManager ? (
            <Button variant="outline" size="sm" className="h-9 self-start" onClick={clearDnr}>
              <ShieldOff aria-hidden /> Remove designation
            </Button>
          ) : (
            <p className="text-xs">Only a manager can change this.</p>
          )}
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <StatusBadge status={b.status} />
        <p className="text-sm text-muted-foreground">
          {[b.address, b.city, b.zip].filter(Boolean).join(', ') || 'No address'}
        </p>
        <p className="text-sm">
          {b.visitCount} visit{b.visitCount === 1 ? '' : 's'}
          {b.lastVisitedAt ? ` · last ${formatWhen(b.lastVisitedAt)} by ${b.lastVisitedByName ?? 'unknown'}` : ''}
        </p>
        {b.nextFollowUpAt ? <p className="text-sm font-medium text-primary">Follow up {formatWhen(b.nextFollowUpAt)}</p> : null}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Button className="col-span-3 h-12 text-base" onClick={onLogVisit}>
          Log visit
        </Button>
        <Button variant="outline" className="h-11" render={<a href={nav.apple} target="_blank" rel="noreferrer" />}>
          <Navigation aria-hidden /> Apple
        </Button>
        <Button variant="outline" className="h-11" render={<a href={nav.google} target="_blank" rel="noreferrer" />}>
          <Navigation aria-hidden /> Google
        </Button>
        <Button variant="outline" className="h-11" disabled={!b.phone} render={b.phone ? <a href={`tel:${b.phone}`} /> : undefined}>
          <Phone aria-hidden /> Call
        </Button>
      </div>

      <section aria-labelledby="details-h" className="flex flex-col gap-2">
        <h3 id="details-h" className="text-sm font-semibold">Business details</h3>
        <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-card p-3">
          <Field label="Type" value={b.category} />
          <Field label="Phone" value={b.phone} />
          <Field label="Manager" value={[b.managerName, b.managerTitle].filter(Boolean).join(', ')} />
          <Field label="Manager attitude" value={ATTITUDE_LABEL[b.managerAttitude as keyof typeof ATTITUDE_LABEL]} />
          <Field label="Interest" value={b.interestLevel} />
          <Field label="Employees" value={b.empCount} />
          <Field label="Payroll offered" value={b.payrollOffered} />
          <Field label="Direct deposit" value={b.directDeposit} />
          <Field label="Opportunity" value={b.opportunity} />
          <Field label="Last outcome" value={b.lastOutcome ? STATUS_META[b.lastOutcome as BusinessStatus]?.label : null} />
        </dl>
      </section>

      <section aria-labelledby="people-h" className="flex flex-col gap-2">
        <h3 id="people-h" className="text-sm font-semibold">People contacted ({data.people.length})</h3>
        {data.people.length ? (
          <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {data.people.map((p) => (
              <li key={p.id} className="flex flex-col gap-0.5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs font-semibold">{PERSON_STATUS_LABEL[p.status]}</span>
                </div>
                <span className="text-xs text-muted-foreground capitalize">
                  {[p.relation, p.position, p.interestLevel !== 'unknown' ? `${p.interestLevel} interest` : null].filter(Boolean).join(' · ')}
                </span>
                {p.contactHidden ? (
                  <span className="text-xs text-muted-foreground">Contact info on file (visible to the rep who collected it and managers)</span>
                ) : p.contactInfo ? (
                  <span className="text-xs">{p.contactInfo}</span>
                ) : null}
                {p.notes ? <span className="text-sm leading-relaxed">{p.notes}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No one recorded yet.</p>
        )}
      </section>

      {data.followUps.some((f) => f.status === 'open') ? (
        <section aria-labelledby="fu-h" className="flex flex-col gap-2">
          <h3 id="fu-h" className="text-sm font-semibold">Open follow-ups</h3>
          <ul className="flex flex-col gap-2">
            {data.followUps
              .filter((f) => f.status === 'open')
              .map((f) => (
                <li key={f.id} className="rounded-lg border bg-card p-3 text-sm">
                  <span className="font-medium">{formatWhen(f.dueAt)}</span> · {f.repName}
                  {f.personName ? ` · with ${f.personName}` : ''}
                  {f.reason ? <p className="text-muted-foreground">{f.reason}</p> : null}
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="hist-h" className="flex flex-col gap-2">
        <h3 id="hist-h" className="text-sm font-semibold">Visit history</h3>
        {data.visits.length ? (
          <ol className="flex flex-col gap-3 border-l-2 pl-4">
            {data.visits.map((v) => (
              <li key={v.id} className="relative flex flex-col gap-1">
                <span aria-hidden className="absolute top-1.5 -left-[1.4rem] size-3 rounded-full border-2 border-background" style={{ background: STATUS_META[v.outcome].color }} />
                <p className="text-sm font-semibold">
                  {formatDay(v.visitedAt)} — {v.repName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(v.visitedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · Status: {STATUS_META[v.outcome].label}
                  {v.editedAt ? ` · edited by ${v.editedByName ?? 'someone'}` : ''}
                </p>
                {v.notes ? <p className="text-sm leading-relaxed">{v.notes}</p> : null}
                {v.people.length ? (
                  <p className="text-xs text-muted-foreground">
                    Spoke with {v.people.map((p) => `${p.personName} (${PERSON_STATUS_LABEL[p.status]})`).join(', ')}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No visits yet.</p>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        Added by {b.createdByName ?? 'import'}
        {b.isSample ? ' · Sample data' : ''}
      </p>
    </div>
  )
}
