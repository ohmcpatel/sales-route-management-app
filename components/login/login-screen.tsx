'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Delete, ShieldCheck } from 'lucide-react'
import { Brand } from '@/components/brand'
import { AddEmployeeDialog } from '@/components/login/add-employee-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher } from '@/lib/client'

type Member = { id: string; name: string; role: string; badgeId: string | null; hasPin?: boolean }

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function LoginScreen() {
  const { data, isLoading, mutate } = useSWR<{ employees: Member[] }>('/api/employees', fetcher)
  const [picked, setPicked] = useState<Member | null>(null)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 py-4 md:px-8">
        <Brand />
        <AddEmployeeDialog onCreated={() => mutate()} />
      </header>

      <main className="flex flex-1 items-center justify-center px-5 pb-16">
        <div className="flex w-full max-w-md flex-col gap-8">
          {picked ? (
            <PinStep member={picked} onBack={() => setPicked(null)} />
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Start your day</p>
                <h1 className="text-balance text-3xl font-semibold tracking-tight">Who&apos;s heading out?</h1>
                <p className="text-pretty leading-relaxed text-muted-foreground">Pick your name, then enter your PIN.</p>
              </div>

              <ul className="flex flex-col gap-2" aria-label="Team members">
                {isLoading &&
                  Array.from({ length: 2 }).map((_, i) => (
                    <li key={i}>
                      <Skeleton className="h-16 w-full rounded-xl" />
                    </li>
                  ))}
                {data?.employees.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => setPicked(m)}
                      className="group flex min-h-16 w-full items-center gap-4 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/50 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="flex size-10 items-center justify-center rounded-full bg-secondary font-mono text-sm font-medium text-secondary-foreground">
                        {initials(m.name)}
                      </span>
                      <span className="flex flex-1 flex-col">
                        <span className="font-medium">{m.name}</span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          {m.role === 'manager' ? (
                            <>
                              <ShieldCheck className="size-3.5" aria-hidden /> Manager
                            </>
                          ) : (
                            'Field rep'
                          )}
                          {m.badgeId ? <span className="font-mono">{` · ${m.badgeId}`}</span> : null}
                        </span>
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                ))}
                {data && data.employees.length === 0 && (
                  <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No one on the team yet. Use New employee to add the first rep.
                  </li>
                )}
              </ul>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function PinStep({ member, onBack }: { member: Member; onBack: () => void }) {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [password, setPassword] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(value = pin) {
    if (value.length < 4) return
    setBusy(true)
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ employeeId: member.id, pin: value, password: password || undefined }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (body.needsPassword) setNeedsPassword(true)
        throw new Error(body.error ?? 'Could not sign in')
      }
      if (body.created) toast.success('PIN set. Use it next time you sign in.')
      router.push('/app')
      router.refresh()
    } catch (err) {
      toast.error((err as Error).message)
      setPin('')
      setBusy(false)
    }
  }

  function press(d: string) {
    if (busy || pin.length >= 6) return
    setPin(pin + d)
  }

  return (
    <div className="flex flex-col gap-6">
      <Button variant="ghost" className="h-11 self-start" onClick={onBack}>
        <ArrowLeft aria-hidden /> Back
      </Button>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{member.name}</h1>
        <p className="text-sm text-muted-foreground">
          Enter your 4 to 6 digit PIN. First time here? The PIN you enter becomes your PIN.
        </p>
      </div>
      <div className="flex justify-center gap-3" aria-live="polite" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} aria-hidden className={`size-4 rounded-full border-2 ${i < pin.length ? 'border-primary bg-primary' : 'border-muted-foreground/40'}`} />
        ))}
      </div>
      {needsPassword ? (
        <Input
          type="password"
          aria-label="Manager password"
          placeholder="Manager password (one time, to set your PIN)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-12 text-base"
          autoComplete="current-password"
        />
      ) : null}
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Button key={d} variant="outline" className="h-16 text-2xl font-semibold" onClick={() => press(d)} disabled={busy}>
            {d}
          </Button>
        ))}
        <Button variant="ghost" className="h-16" onClick={() => setPin(pin.slice(0, -1))} disabled={busy || !pin} aria-label="Delete digit">
          <Delete aria-hidden />
        </Button>
        <Button variant="outline" className="h-16 text-2xl font-semibold" onClick={() => press('0')} disabled={busy}>
          0
        </Button>
        <Button className="h-16 text-base" onClick={() => submit()} disabled={busy || pin.length < 4}>
          {busy ? '...' : 'Enter'}
        </Button>
      </div>
    </div>
  )
}
