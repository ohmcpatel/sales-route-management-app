'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, LockKeyhole } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/client'

export function ManagerGate({ name, hasPassword }: { name: string; hasPassword: boolean }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!hasPassword && password !== confirm) {
      setError('Passwords do not match')
      return
    }
    setBusy(true)
    try {
      const r = await api<{ created?: boolean }>('/api/manager/unlock', { method: 'POST', json: { password } })
      if (r.created) toast.success('Manager password created')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock')
      setBusy(false)
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5 rounded-xl border bg-card p-6">
        <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <LockKeyhole className="size-5" aria-hidden />
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">
            {hasPassword ? 'Manager dashboard' : 'Create your manager password'}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {hasPassword
              ? `Enter your password to view the team, ${name}.`
              : 'First time here. Set a password so only you can open the team dashboard.'}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mgr-pw">Password</Label>
          <Input
            id="mgr-pw"
            type="password"
            autoComplete={hasPassword ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={hasPassword ? 1 : 8}
            required
            autoFocus
          />
        </div>
        {!hasPassword && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mgr-pw2">Confirm password</Label>
            <Input id="mgr-pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} required />
            <p className="text-xs text-muted-foreground">At least 8 characters.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {hasPassword ? 'Unlock' : 'Create password'}
        </Button>
      </form>
    </main>
  )
}
