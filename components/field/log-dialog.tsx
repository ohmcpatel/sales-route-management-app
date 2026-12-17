'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { useSWRConfig } from 'swr'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { OUTCOMES, type Outcome } from '@/lib/db/schema'
import { STAGE_LABELS, STAGES, type Stage } from '@/lib/loa'
import { formatDuration, OUTCOME_LABELS, todayLocal } from '@/lib/stats'
import { cn } from '@/lib/utils'
import type { LogPrefill } from './field-provider'

export function useRefreshField() {
  const { mutate } = useSWRConfig()
  return () =>
    mutate(
      (key) =>
        typeof key === 'string' && ['/api/day', '/api/zip', '/api/team', '/api/report'].some((p) => key.startsWith(p)),
    )
}

const FUNNEL_STAGES = STAGES.slice(1)

type Props = {
  open: boolean
  prefill: LogPrefill
  timerSeconds: number
  onOpenChange: (open: boolean) => void
  onSavedNew: () => void
}

export function LogDialog({ open, prefill, timerSeconds, onOpenChange, onSavedNew }: Props) {
  const existing = prefill.log
  const refresh = useRefreshField()
  const [placeName, setPlaceName] = useState(existing?.placeName ?? prefill.placeName ?? '')
  const [outcome, setOutcome] = useState<Outcome>(existing?.outcome ?? 'pitched')
  const [contactName, setContactName] = useState(existing?.contactName ?? '')
  const [contactRole, setContactRole] = useState(existing?.contactRole ?? '')
  const [employees, setEmployees] = useState(existing?.employeeCount?.toString() ?? '')
  const [stage, setStage] = useState<Stage>(
    existing?.stage && existing.stage !== 'visited' ? existing.stage : 'intro',
  )
  const [seconds, setSeconds] = useState(existing?.durationSeconds ?? timerSeconds)
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const employeeCount = employees.trim() === '' ? null : Number(employees)
    if (employeeCount !== null && (!Number.isInteger(employeeCount) || employeeCount < 0)) {
      toast.error('Employee count must be a whole number.')
      return
    }
    setSaving(true)
    const body = {
      placeId: existing?.placeId ?? prefill.placeId ?? null,
      placeName,
      logDate: existing?.logDate ?? prefill.date ?? todayLocal(),
      contactName,
      contactRole,
      employeeCount,
      outcome,
      stage: outcome === 'no_contact' ? 'visited' : stage,
      durationSeconds: Math.max(0, Math.round(seconds)),
      notes,
    }
    try {
      if (existing) await api(`/api/logs/${existing.id}`, { method: 'PATCH', json: body })
      else await api('/api/logs', { method: 'POST', json: body })
      toast.success(outcome === 'sale' ? 'Sale logged. Nice work!' : 'Interaction logged.')
      if (!existing) onSavedNew()
      onOpenChange(false)
      refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  const contacted = outcome !== 'no_contact'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={save} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{existing ? 'Edit interaction' : 'Log interaction'}</DialogTitle>
            <DialogDescription>Record who you spoke with and how it went.</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="log-place">Business</Label>
            <Input
              id="log-place"
              value={placeName}
              onChange={(e) => setPlaceName(e.target.value)}
              required
              maxLength={160}
              placeholder="e.g. Main Street Dental"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Outcome</legend>
            <div className="flex flex-wrap gap-2">
              {OUTCOMES.map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={outcome === o}
                  onClick={() => setOutcome(o)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-sm transition-colors',
                    outcome === o
                      ? o === 'sale'
                        ? 'border-sale bg-sale text-sale-foreground'
                        : 'border-primary bg-primary text-primary-foreground'
                      : 'bg-card hover:bg-muted',
                  )}
                >
                  {OUTCOME_LABELS[o]}
                </button>
              ))}
            </div>
          </fieldset>

          {contacted && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="log-contact">Person you spoke to</Label>
                <Input
                  id="log-contact"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  maxLength={120}
                  placeholder="Name"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="log-role">Their role</Label>
                <Input
                  id="log-role"
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value)}
                  maxLength={80}
                  placeholder="Owner, office manager..."
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="log-employees">Employees working there</Label>
              <Input
                id="log-employees"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={employees}
                onChange={(e) => setEmployees(e.target.value)}
                placeholder="e.g. 12"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="log-minutes">Interaction time (minutes)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="log-minutes"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  value={Math.round((seconds / 60) * 10) / 10}
                  onChange={(e) => setSeconds(Math.max(0, Number(e.target.value) || 0) * 60)}
                />
                {!existing && timerSeconds > 0 && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setSeconds(timerSeconds)}>
                    Use timer {formatDuration(timerSeconds)}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {contacted && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">How far did it get?</legend>
              <p className="mb-1 text-xs leading-relaxed text-muted-foreground">
                Pick the furthest step. Earlier steps count automatically toward your LOA.
              </p>
              <ol className="flex flex-col gap-1.5">
                {FUNNEL_STAGES.map((s, i) => {
                  const reached = i <= FUNNEL_STAGES.indexOf(stage)
                  return (
                    <li key={s}>
                      <button
                        type="button"
                        aria-pressed={stage === s}
                        onClick={() => setStage(s)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                          stage === s ? 'border-primary bg-primary/10' : 'bg-card hover:bg-muted',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold',
                            reached ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground',
                          )}
                          aria-hidden="true"
                        >
                          {i + 1}
                        </span>
                        <span className={cn(reached ? 'font-medium' : 'text-muted-foreground')}>{STAGE_LABELS[s]}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </fieldset>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="log-notes">Notes</Label>
            <Textarea
              id="log-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Objections, next steps, best time to come back..."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !placeName.trim()}>
              {saving ? 'Saving...' : existing ? 'Save changes' : 'Log it'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
