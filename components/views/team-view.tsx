'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Check, Copy, LogOut, UserMinus } from 'lucide-react'
import { toast } from 'sonner'
import useSWR, { useSWRConfig } from 'swr'
import { DateNav, Empty, PageHeader } from '@/components/field/widgets'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher, ROLE_LABELS, type Goals, type Me, type Membership } from '@/lib/api'
import { formatDuration, todayLocal, type DayStats } from '@/lib/stats'
import { cn } from '@/lib/utils'

type Role = keyof typeof ROLE_LABELS
type Member = {
  userId: string
  role: Role
  name: string
  email?: string
  stats?: DayStats
  goals?: Goals
  reported?: boolean
}
type TeamData = { membership: Membership; members: Member[]; date?: string }

function useTeamRefresh() {
  const { mutate } = useSWRConfig()
  return () => mutate((key) => typeof key === 'string' && (key.startsWith('/api/team') || key === '/api/me'))
}

export function TeamView() {
  const { data: me } = useSWR<Me>('/api/me', fetcher)
  if (!me) return <Skeleton className="h-64 rounded-xl" />
  if (!me.membership) return <NoTeam />
  return <TeamDashboard me={me} membership={me.membership} />
}

function NoTeam() {
  const refresh = useTeamRefresh()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)

  async function submit(kind: 'create' | 'join', e: React.FormEvent) {
    e.preventDefault()
    setBusy(kind)
    try {
      if (kind === 'create') await api('/api/team', { method: 'POST', json: { name } })
      else await api('/api/team/join', { method: 'POST', json: { code } })
      toast.success(kind === 'create' ? 'Team created. You are the manager.' : 'You joined the team')
      refresh()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader title="Team" description="Join your crew to share results with your team lead and manager." />
      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={(e) => submit('join', e)} className="flex flex-col gap-4 rounded-xl border bg-card p-5 md:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-medium">Join a team</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">Ask your manager for the 6-character join code.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="code">Join code</Label>
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={6}
              required
              autoComplete="off"
              className="font-mono tracking-widest uppercase"
              placeholder="ABC234"
            />
          </div>
          <Button type="submit" disabled={busy !== null || code.length !== 6}>
            {busy === 'join' ? 'Joining...' : 'Join team'}
          </Button>
        </form>

        <form onSubmit={(e) => submit('create', e)} className="flex flex-col gap-4 rounded-xl border bg-card p-5 md:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-medium">Start a team</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{"You'll be the manager and get a code to share with reps."}</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="team-name">Team name</Label>
            <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required placeholder="North Metro Crew" />
          </div>
          <Button type="submit" variant="outline" disabled={busy !== null}>
            {busy === 'create' ? 'Creating...' : 'Create team'}
          </Button>
        </form>
      </div>
    </>
  )
}

function TeamDashboard({ me, membership }: { me: Me; membership: NonNullable<Membership> }) {
  const [date, setDate] = useState(todayLocal)
  const oversee = membership.role === 'lead' || membership.role === 'manager'
  const { data } = useSWR<TeamData>(`/api/team?date=${date}`, fetcher)
  const refresh = useTeamRefresh()
  const [copied, setCopied] = useState(false)

  async function copyCode() {
    await navigator.clipboard.writeText(membership.joinCode).catch(() => null)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function leave() {
    if (!window.confirm(`Leave ${membership.teamName}?`)) return
    try {
      await api('/api/team/leave', { method: 'POST' })
      toast.success('You left the team')
      refresh()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const members = data?.members ?? []
  const totals = members.reduce(
    (t, m) => ({
      contacts: t.contacts + (m.stats?.contacts ?? 0),
      sales: t.sales + (m.stats?.sales ?? 0),
      loas: t.loas + (m.stats?.scans ?? 0),
      reported: t.reported + (m.reported ? 1 : 0),
    }),
    { contacts: 0, sales: 0, loas: 0, reported: 0 },
  )

  return (
    <>
      <PageHeader title={membership.teamName} description={`You are a ${ROLE_LABELS[membership.role].toLowerCase()} on this team.`}>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={copyCode} aria-label={`Copy join code ${membership.joinCode}`}>
            {copied ? <Check /> : <Copy />}
            <span className="font-mono tracking-widest">{membership.joinCode}</span>
          </Button>
          <Button variant="ghost" onClick={leave}>
            <LogOut />
            Leave
          </Button>
        </div>
      </PageHeader>

      {oversee ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-medium">Team results</h2>
            <DateNav date={date} onChange={setDate} />
          </div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
            {[
              { label: 'Businesses talked to', value: totals.contacts },
              { label: 'Sales', value: totals.sales },
              { label: 'Scans', value: totals.loas },
              { label: 'Reviews in', value: `${totals.reported}/${members.length}` },
            ].map((i) => (
              <div key={i.label} className="flex flex-col gap-1 bg-card p-4">
                <dt className="text-xs text-muted-foreground">{i.label}</dt>
                <dd className="font-mono text-2xl font-semibold tabular-nums">{i.value}</dd>
              </div>
            ))}
          </dl>
          {!data ? (
            <Skeleton className="h-48 rounded-xl" />
          ) : (
            <MemberTable members={members} me={me} myRole={membership.role} date={date} onChanged={refresh} />
          )}
        </div>
      ) : (
        <section aria-labelledby="roster-heading" className="flex flex-col gap-3">
          <h2 id="roster-heading" className="font-medium">
            Roster
          </h2>
          {!data ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : members.length === 0 ? (
            <Empty>No one else here yet.</Empty>
          ) : (
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm font-medium">
                    {m.name}
                    {m.userId === me.user.id && <span className="text-muted-foreground"> (you)</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{ROLE_LABELS[m.role]}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Your team lead and manager can see your daily numbers and end-of-day reviews.
          </p>
        </section>
      )}
    </>
  )
}

function MemberTable({
  members,
  me,
  myRole,
  date,
  onChanged,
}: {
  members: Member[]
  me: Me
  myRole: Role
  date: string
  onChanged: () => void
}) {
  const isManager = myRole === 'manager'

  async function setRole(userId: string, role: Role) {
    try {
      await api(`/api/team/members/${userId}`, { method: 'PATCH', json: { role } })
      toast.success('Role updated')
      onChanged()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  async function removeMember(m: Member) {
    if (!window.confirm(`Remove ${m.name} from the team?`)) return
    try {
      await api(`/api/team/members/${m.userId}`, { method: 'DELETE' })
      toast.success(`${m.name} removed`)
      onChanged()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="px-4 py-3 font-medium">Rep</th>
            <th scope="col" className="px-4 py-3 font-medium">Role</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Talked to</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Sales</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Scans</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Talk time</th>
            <th scope="col" className="px-4 py-3 font-medium">Review</th>
            {isManager && <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {members.map((m) => {
            const s = m.stats
            const hitContacts = s && m.goals && s.contacts >= m.goals.contactGoal
            const hitSales = s && m.goals && m.goals.salesGoal > 0 && s.sales >= m.goals.salesGoal
            const isMe = m.userId === me.user.id
            return (
              <tr key={m.userId}>
                <td className="px-4 py-3">
                  <Link
                    href={isMe ? '/app/sheet' : `/app/team/${m.userId}?date=${date}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {m.name}
                    {isMe && <span className="text-muted-foreground"> (you)</span>}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {isManager && !isMe ? (
                    <Select items={ROLE_LABELS} value={m.role} onValueChange={(v) => v && setRole(m.userId, v as Role)}>
                      <SelectTrigger size="sm" className="w-32" aria-label={`Role for ${m.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-muted-foreground">{ROLE_LABELS[m.role]}</span>
                  )}
                </td>
                <td className={cn('px-4 py-3 text-right font-mono tabular-nums', hitContacts && 'font-semibold text-primary')}>
                  {s?.contacts ?? 0}/{m.goals?.contactGoal ?? '-'}
                </td>
                <td className={cn('px-4 py-3 text-right font-mono tabular-nums', hitSales && 'font-semibold text-sale')}>
                  {s?.sales ?? 0}/{m.goals?.salesGoal ?? '-'}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {s?.scans ?? 0}/{m.goals?.scanGoal ?? '-'}
                    </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatDuration(s?.totalSeconds ?? 0)}</td>
                <td className="px-4 py-3 text-xs">
                  {m.reported ? <span className="font-medium text-primary">Submitted</span> : <span className="text-muted-foreground">Pending</span>}
                </td>
                {isManager && (
                  <td className="px-4 py-3 text-right">
                    {!isMe && (
                      <Button variant="ghost" size="icon" onClick={() => removeMember(m)} aria-label={`Remove ${m.name}`}>
                        <UserMinus />
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
