'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/client'

export function AddEmployeeDialog({
  onCreated,
  variant = 'outline',
  trigger,
}: {
  onCreated: () => void
  variant?: 'outline' | 'default'
  trigger?: React.ReactElement
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setSaving(true)
    try {
      await api('/api/employees', {
        method: 'POST',
        json: { name: String(form.get('name') ?? ''), badgeId: String(form.get('badgeId') ?? '') },
      })
      toast.success('Employee added')
      setOpen(false)
      onCreated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add employee')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger render={trigger} />
      ) : (
        <DialogTrigger render={<Button variant={variant} size="lg" />}>
          <UserPlus aria-hidden />
          New employee
        </DialogTrigger>
      )}
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Add a new employee</DialogTitle>
            <DialogDescription>They&apos;ll show up on the sign-in screen and in the manager dashboard.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="emp-name">Full name</Label>
            <Input id="emp-name" name="name" required minLength={2} maxLength={60} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="emp-badge">ID badge (optional)</Label>
            <Input id="emp-badge" name="badgeId" maxLength={20} placeholder="CUR641" className="font-mono" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={saving}>
              {saving ? 'Adding...' : 'Add employee'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
