'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, Save, UserMinus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HistoryView } from '@/components/history/history-view'
import { RouteWorkspace } from '@/components/route/route-workspace'
import { DailySheetView } from '@/components/sheet/daily-sheet-view'
import { api } from '@/lib/client'

type Employee = { id: string; name: string; badgeId: string | null; dailyGoal: number; role: string }

export function EmployeeDetail({ employee, isSelf, initialDate }: { employee: Employee; isSelf: boolean; initialDate?: string }) {
  const router = useRouter()
  const [tab, setTab] = useState(initialDate ? 'sheet' : 'route')
  const [sheetDate, setSheetDate] = useState(initialDate)
  const [name, setName] = useState(employee.name)
  const [badgeId, setBadgeId] = useState(employee.badgeId ?? '')
  const [goal, setGoal] = useState(String(employee.dailyGoal))
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api(`/api/employees/${employee.id}`, {
        method: 'PATCH',
        json: { name, badgeId, dailyGoal: Number(goal) },
      })
      toast.success('Saved')
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    try {
      await api(`/api/employees/${employee.id}`, { method: 'DELETE' })
      toast.success(`${employee.name} removed`)
      router.push('/app/manager')
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove')
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" nativeButton={false} render={<Link href="/app/manager" aria-label="Back to team" />}>
            <ArrowLeft aria-hidden />
          </Button>
          <div className="flex flex-col">
            <h1 className="text-2xl font-semibold tracking-tight">{employee.name}</h1>
            <span className="text-sm text-muted-foreground">
              {employee.role === 'manager' ? 'Lead / manager' : 'Sales rep'}
              {employee.badgeId ? ` · ${employee.badgeId}` : ''}
            </span>
          </div>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList>
          <TabsTrigger value="route">Current route</TabsTrigger>
          <TabsTrigger value="sheet">Daily sheet</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="route" className="mt-4 overflow-hidden rounded-xl border">
          <RouteWorkspace employeeId={employee.id} readOnly />
        </TabsContent>

        <TabsContent value="sheet" className="mt-4">
          <DailySheetView key={sheetDate ?? 'today'} employeeId={employee.id} initialDate={sheetDate} />
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <HistoryView
            employeeId={employee.id}
            sheetHref={(d) => `/app/manager/${employee.id}?date=${d}`}
          />
        </TabsContent>

        <TabsContent value="settings" className="mt-4">
          <div className="flex max-w-lg flex-col gap-6">
            <form onSubmit={save} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="e-name">Name</Label>
                <Input id="e-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="e-badge">ID badge</Label>
                  <Input id="e-badge" value={badgeId} onChange={(e) => setBadgeId(e.target.value)} maxLength={20} className="font-mono" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="e-goal">Daily business goal</Label>
                  <Input id="e-goal" type="number" min={1} max={30} value={goal} onChange={(e) => setGoal(e.target.value)} className="font-mono" required />
                </div>
              </div>
              <Button type="submit" className="self-start" disabled={saving}>
                <Save aria-hidden /> {saving ? 'Saving...' : 'Save changes'}
              </Button>
            </form>

            {!isSelf && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-destructive/30 p-5">
                <div className="flex flex-col gap-1">
                  <span className="font-medium">Remove employee</span>
                  <span className="text-sm text-muted-foreground">Hides them from sign-in. Their history is kept.</span>
                </div>
                <AlertDialog>
                  <AlertDialogTrigger render={<Button variant="destructive" />}>
                    <UserMinus aria-hidden /> Remove
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remove {employee.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        They will no longer appear on the sign-in screen. Past visits and sheets stay in the database.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={remove}>Remove</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </main>
  )
}
