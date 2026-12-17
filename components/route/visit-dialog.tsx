'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { StopRow } from '@/lib/client'
import type { Contact } from '@/lib/db/schema'
import { emptyContact, FUNNEL_LABELS } from '@/lib/stats'
import { cn } from '@/lib/utils'

const STEPS = ['intro', 'pres', 'scan', 'dl', 'dd', 'cbfb'] as const

export type VisitPayload = {
  empCount: string
  managerOwner: string
  notes: string
  contacts: Contact[]
}

function VisitForm({
  stop,
  saving,
  onSave,
}: {
  stop: StopRow
  saving: boolean
  onSave: (payload: VisitPayload) => void
}) {
  const [empCount, setEmpCount] = useState(stop.empCount ?? '')
  const [managerOwner, setManagerOwner] = useState(stop.managerOwner ?? '')
  const [notes, setNotes] = useState(stop.notes ?? '')
  const [contacts, setContacts] = useState<Contact[]>(stop.contacts?.length ? stop.contacts : [emptyContact()])

  function update(i: number, patch: Partial<Contact>) {
    setContacts((cs) => cs.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))
  }

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        onSave({
          empCount,
          managerOwner,
          notes,
          contacts: contacts.filter((c) => c.name.trim() || STEPS.some((k) => c[k]) || c.payroll || c.note),
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>{stop.name}</DialogTitle>
        <DialogDescription>{stop.address ?? stop.category ?? 'Log what happened at this stop.'}</DialogDescription>
      </DialogHeader>

      <div className="-mx-1 flex max-h-[60dvh] flex-col gap-5 overflow-y-auto px-1">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-count"># Emp (shift/total)</Label>
            <Input id="emp-count" value={empCount} onChange={(e) => setEmpCount(e.target.value)} placeholder="4/12" className="font-mono" maxLength={30} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mgr">Manager / owner</Label>
            <Input id="mgr" value={managerOwner} onChange={(e) => setManagerOwner(e.target.value)} placeholder="Max" maxLength={80} />
          </div>
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium">People you talked to</legend>
          {contacts.map((c, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3">
              <div className="flex items-center gap-2">
                <Input
                  aria-label={`Customer ${i + 1} name`}
                  value={c.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  placeholder={`Customer ${i + 1} name`}
                  className="flex-1 bg-card"
                  maxLength={80}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove customer ${i + 1}`}
                  onClick={() => setContacts((cs) => (cs.length > 1 ? cs.filter((_, idx) => idx !== i) : [emptyContact()]))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Funnel steps for customer ${i + 1}`}>
                {STEPS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={c[k]}
                    onClick={() => update(i, { [k]: !c[k] })}
                    className={cn(
                      'rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors',
                      c[k] ? 'border-done bg-done text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {FUNNEL_LABELS[k]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-[6rem_1fr] gap-2">
                <Input
                  aria-label={`Payroll for customer ${i + 1}`}
                  value={c.payroll}
                  onChange={(e) => update(i, { payroll: e.target.value })}
                  placeholder="Payroll"
                  className="bg-card"
                  maxLength={40}
                />
                <Input
                  aria-label={`Note for customer ${i + 1}`}
                  value={c.note}
                  onChange={(e) => update(i, { note: e.target.value })}
                  placeholder="Note (e.g. when is pay date)"
                  className="bg-card"
                  maxLength={300}
                />
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => setContacts((cs) => [...cs, emptyContact()])}>
            <Plus aria-hidden /> Add person
          </Button>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="stop-notes">Business notes</Label>
          <Textarea id="stop-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Talk to corporate, come back Thursday..." maxLength={1000} />
        </div>
      </div>

      <DialogFooter>
        <Button type="submit" disabled={saving} className="bg-done text-primary-foreground hover:bg-done/90">
          {saving ? 'Saving...' : stop.status === 'completed' ? 'Update visit' : 'Complete stop'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function VisitDialog({
  stop,
  onClose,
  onSave,
  saving,
}: {
  stop: StopRow | null
  onClose: () => void
  onSave: (payload: VisitPayload) => void
  saving: boolean
}) {
  return (
    <Dialog open={stop !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {stop && <VisitForm key={stop.id} stop={stop} saving={saving} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  )
}
