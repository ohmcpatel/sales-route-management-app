'use client'

import { useState } from 'react'
import { AlertTriangle, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  ATTITUDE_LABEL,
  ATTITUDES,
  INTEREST_LEVELS,
  PERSON_STATUS_LABEL,
  PERSON_STATUSES,
  STATUS_META,
  VISIT_OUTCOMES,
  dateInTz,
  type PersonStatus,
  type VisitOutcome,
} from '@/lib/fieldtrack'
import { submitVisit, type PersonRow } from '@/lib/ft-client'
import { cn } from '@/lib/utils'

type PersonDraft = {
  key: string
  id?: string
  name: string
  position: string
  relation: 'owner' | 'manager' | 'employee'
  status: PersonStatus
  interestLevel: (typeof INTEREST_LEVELS)[number]
  intro: boolean
  wantsSignup: boolean
  wantsFollowUp: boolean
  followUpDate: string
  contactInfo: string
  notes: string
}

const selectClass =
  'h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function newPerson(from?: PersonRow): PersonDraft {
  return {
    key: crypto.randomUUID(),
    id: from?.id,
    name: from?.name ?? '',
    position: from?.position ?? '',
    relation: from?.relation ?? 'employee',
    status: from?.status ?? 'interested',
    interestLevel: (from?.interestLevel as PersonDraft['interestLevel']) ?? 'unknown',
    intro: false,
    wantsSignup: from?.wantsSignup ?? false,
    wantsFollowUp: from?.wantsFollowUp ?? false,
    followUpDate: from?.followUpDate ?? '',
    contactInfo: '',
    notes: '',
  }
}

export function LogVisitForm({
  business,
  knownPeople,
  onDone,
  onCancel,
}: {
  business: { id: string; name: string; doNotReturn: boolean; managerName?: string | null }
  knownPeople: PersonRow[]
  onDone: () => void
  onCancel: () => void
}) {
  const [outcome, setOutcome] = useState<VisitOutcome | null>(null)
  const [followUpAt, setFollowUpAt] = useState('')
  const [notes, setNotes] = useState('')
  const [people, setPeople] = useState<PersonDraft[]>([])
  const [showManager, setShowManager] = useState(false)
  const [manager, setManager] = useState({ managerName: '', managerTitle: '', managerAttitude: 'unknown', interestLevel: 'unknown', empCount: '', payrollOffered: 'unknown', directDeposit: 'unknown', opportunity: '' })
  const [saving, setSaving] = useState(false)
  const [clientId] = useState(() => crypto.randomUUID())

  const askFollowUp = outcome === 'too_busy' || outcome === 'follow_up' || outcome === 'unable_to_reach'
  const patchPerson = (key: string, patch: Partial<PersonDraft>) =>
    setPeople((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)))

  async function save() {
    if (!outcome) {
      toast.error('Pick a visit outcome')
      return
    }
    const missing = people.find((p) => !p.name.trim())
    if (missing) {
      toast.error('Each person needs a name or nickname')
      return
    }
    setSaving(true)
    const now = new Date()
    try {
      const result = await submitVisit({
        clientId,
        businessId: business.id,
        businessName: business.name,
        outcome,
        notes: notes.trim() || null,
        followUpAt: askFollowUp && followUpAt ? new Date(followUpAt).toISOString() : null,
        visitedAt: now.toISOString(),
        visitDate: dateInTz(now),
        profile: showManager
          ? Object.fromEntries(Object.entries(manager).map(([k, v]) => [k, v.trim() ? v.trim() : undefined]))
          : undefined,
        people: people.map(({ key: _k, followUpDate, contactInfo, ...p }) => ({
          ...p,
          followUpDate: p.wantsFollowUp && followUpDate ? followUpDate : null,
          contactInfo: contactInfo.trim() || null,
          position: p.position.trim() || null,
          notes: p.notes.trim() || null,
        })),
      })
      toast.success(result === 'saved' ? `Visit saved: ${STATUS_META[outcome].label}` : 'No signal. Visit saved on this phone and will sync automatically.')
      onDone()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      {business.doNotReturn ? (
        <p className="flex items-start gap-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          This business is marked Do Not Return. The visit will be recorded, but its status stays Do Not Return.
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Outcome</legend>
        <div className="grid grid-cols-2 gap-2">
          {VISIT_OUTCOMES.map((o) => {
            const meta = STATUS_META[o]
            const active = outcome === o
            return (
              <button
                key={o}
                type="button"
                onClick={() => setOutcome(o)}
                aria-pressed={active}
                className={cn(
                  'flex min-h-14 items-center gap-2 rounded-lg border-2 px-3 py-2 text-left text-sm font-semibold leading-tight transition-colors',
                  active ? 'border-foreground bg-accent' : 'border-border bg-card',
                )}
              >
                <span aria-hidden className="size-4 shrink-0 rounded-full border border-foreground/30" style={{ background: meta.color }} />
                {meta.label}
              </button>
            )
          })}
        </div>
      </fieldset>

      {askFollowUp ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="fu-at">Come back on (optional)</Label>
          <Input id="fu-at" type="datetime-local" value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} className="h-11 text-base" />
          <div className="flex flex-wrap gap-2">
            {[
              ['In 2 hours', 2 / 24],
              ['Tomorrow', 1],
              ['Next week', 7],
            ].map(([label, days]) => (
              <Button
                key={label as string}
                type="button"
                variant="outline"
                size="sm"
                className="h-9"
                onClick={() => {
                  const d = new Date(Date.now() + (days as number) * 86_400_000)
                  if ((days as number) >= 1) d.setHours(10, 0, 0, 0)
                  const pad = (n: number) => String(n).padStart(2, '0')
                  setFollowUpAt(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`)
                }}
              >
                {label as string}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="visit-notes">Notes</Label>
        <Textarea id="visit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Who you spoke with, what they said, best time to return" className="text-base" />
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="people-heading">
        <div className="flex items-center justify-between">
          <h3 id="people-heading" className="text-sm font-semibold">People spoken to ({people.length})</h3>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setPeople((l) => [...l, newPerson()])}>
            <Plus aria-hidden /> Add person
          </Button>
        </div>
        {knownPeople.length ? (
          <div className="flex flex-wrap gap-2">
            {knownPeople
              .filter((k) => !people.some((p) => p.id === k.id))
              .slice(0, 8)
              .map((k) => (
                <Button key={k.id} type="button" variant="secondary" size="sm" className="h-9" onClick={() => setPeople((l) => [...l, newPerson(k)])}>
                  <Plus aria-hidden /> {k.name}
                </Button>
              ))}
          </div>
        ) : null}
        {people.map((p, i) => (
          <div key={p.key} className="flex flex-col gap-3 rounded-lg border bg-card p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Person {i + 1}</span>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove person ${i + 1}`} onClick={() => setPeople((l) => l.filter((x) => x.key !== p.key))}>
                <Trash2 aria-hidden />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label="Name or nickname" placeholder="Name or nickname" value={p.name} onChange={(e) => patchPerson(p.key, { name: e.target.value })} className="col-span-2 h-11 text-base" />
              <Input aria-label="Job position" placeholder="Position" value={p.position} onChange={(e) => patchPerson(p.key, { position: e.target.value })} className="h-11 text-base" />
              <select aria-label="Role" className={selectClass} value={p.relation} onChange={(e) => patchPerson(p.key, { relation: e.target.value as PersonDraft['relation'] })}>
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
                <option value="owner">Owner</option>
              </select>
              <select aria-label="Status" className={selectClass} value={p.status} onChange={(e) => patchPerson(p.key, { status: e.target.value as PersonStatus })}>
                {PERSON_STATUSES.map((s) => (
                  <option key={s} value={s}>{PERSON_STATUS_LABEL[s]}</option>
                ))}
              </select>
              <select aria-label="Interest level" className={selectClass} value={p.interestLevel} onChange={(e) => patchPerson(p.key, { interestLevel: e.target.value as PersonDraft['interestLevel'] })}>
                {INTEREST_LEVELS.map((s) => (
                  <option key={s} value={s}>{s === 'unknown' ? 'Interest: unknown' : `Interest: ${s}`}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {(
                [
                  ['intro', 'Got product intro'],
                  ['wantsSignup', 'Wants to sign up'],
                  ['wantsFollowUp', 'Wants follow-up'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" className="size-5 accent-primary" checked={p[field]} onChange={(e) => patchPerson(p.key, { [field]: e.target.checked })} />
                  {label}
                </label>
              ))}
            </div>
            {p.wantsFollowUp ? (
              <Input aria-label="Preferred follow-up date" type="date" value={p.followUpDate} onChange={(e) => patchPerson(p.key, { followUpDate: e.target.value })} className="h-11 text-base" />
            ) : null}
            <Input aria-label="Contact info (optional, only if offered)" placeholder="Contact info, only if they offered it" value={p.contactInfo} onChange={(e) => patchPerson(p.key, { contactInfo: e.target.value })} className="h-11 text-base" />
            <Textarea aria-label="Conversation notes" placeholder="Conversation notes" rows={2} value={p.notes} onChange={(e) => patchPerson(p.key, { notes: e.target.value })} className="text-base" />
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <Button type="button" variant="outline" className="h-11 justify-between" onClick={() => setShowManager((v) => !v)} aria-expanded={showManager}>
          Manager and business details
          <span className="text-muted-foreground">{showManager ? 'Hide' : 'Add'}</span>
        </Button>
        {showManager ? (
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label="Manager name" placeholder={business.managerName ? `Manager: ${business.managerName}` : 'Manager name'} value={manager.managerName} onChange={(e) => setManager({ ...manager, managerName: e.target.value })} className="h-11 text-base" />
            <Input aria-label="Manager title" placeholder="Manager title" value={manager.managerTitle} onChange={(e) => setManager({ ...manager, managerTitle: e.target.value })} className="h-11 text-base" />
            <select aria-label="Manager attitude toward reps" className={selectClass} value={manager.managerAttitude} onChange={(e) => setManager({ ...manager, managerAttitude: e.target.value })}>
              {ATTITUDES.map((a) => (
                <option key={a} value={a}>{a === 'unknown' ? 'Attitude: unknown' : ATTITUDE_LABEL[a]}</option>
              ))}
            </select>
            <select aria-label="Business interest level" className={selectClass} value={manager.interestLevel} onChange={(e) => setManager({ ...manager, interestLevel: e.target.value })}>
              {INTEREST_LEVELS.map((s) => (
                <option key={s} value={s}>{s === 'unknown' ? 'Interest: unknown' : `Interest: ${s}`}</option>
              ))}
            </select>
            <select aria-label="Payroll offered" className={selectClass} value={manager.payrollOffered} onChange={(e) => setManager({ ...manager, payrollOffered: e.target.value })}>
              <option value="unknown">Payroll: unknown</option>
              <option value="yes">Payroll: yes</option>
              <option value="no">Payroll: no</option>
            </select>
            <select aria-label="Direct deposit offered" className={selectClass} value={manager.directDeposit} onChange={(e) => setManager({ ...manager, directDeposit: e.target.value })}>
              <option value="unknown">Direct deposit: unknown</option>
              <option value="yes">Direct deposit: yes</option>
              <option value="no">Direct deposit: no</option>
            </select>
            <Input aria-label="Number of employees" placeholder="# employees" inputMode="numeric" value={manager.empCount} onChange={(e) => setManager({ ...manager, empCount: e.target.value })} className="h-11 text-base" />
            <Input aria-label="Sales opportunity" placeholder="Opportunity" value={manager.opportunity} onChange={(e) => setManager({ ...manager, opportunity: e.target.value })} className="h-11 text-base" />
          </div>
        ) : null}
      </section>

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button type="button" variant="outline" className="h-12 flex-1" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" className="h-12 flex-[2] text-base" onClick={save} disabled={saving || !outcome}>
          {saving ? 'Saving...' : 'Save visit'}
        </Button>
      </div>
    </div>
  )
}
