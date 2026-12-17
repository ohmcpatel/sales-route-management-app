'use client'

import { useState } from 'react'
import { Download, Plus } from 'lucide-react'
import { toast } from 'sonner'
import useSWR from 'swr'
import { useField } from '@/components/field/field-provider'
import { useRefreshField } from '@/components/field/log-dialog'
import { LogTable, logsToCsv } from '@/components/field/log-table'
import { DateNav, Empty, GoalTally, PageHeader } from '@/components/field/widgets'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, fetcher, type DayData } from '@/lib/api'
import type { FieldLog } from '@/lib/db/schema'
import { todayLocal } from '@/lib/stats'

export function SheetView() {
  const [date, setDate] = useState(todayLocal)
  const { data } = useSWR<DayData>(`/api/day?date=${date}`, fetcher)
  const { openLog } = useField()
  const refresh = useRefreshField()
  const [toDelete, setToDelete] = useState<FieldLog | null>(null)

  function exportCsv() {
    if (!data) return
    const blob = new Blob([logsToCsv(data.logs)], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fieldroute-${date}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function confirmDelete() {
    if (!toDelete) return
    try {
      await api(`/api/logs/${toDelete.id}`, { method: 'DELETE' })
      refresh()
      toast.success('Visit deleted')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setToDelete(null)
    }
  }

  return (
    <>
      <PageHeader title="Tracking sheet" description="Every visit for the day: who you spoke with, company size, outcome, and how far each visit got.">
        <div className="flex flex-wrap items-center gap-2">
          <DateNav date={date} onChange={setDate} />
          <Button variant="outline" onClick={exportCsv} disabled={!data?.logs.length}>
            <Download />
            CSV
          </Button>
        </div>
      </PageHeader>

      <div className="flex flex-col gap-6">
        {!data ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : (
          <>
            <GoalTally
              stats={data.stats}
              goals={data.goals}
              action={
                <Button onClick={() => openLog({ date })}>
                  <Plus />
                  Add visit
                </Button>
              }
            />
            {data.logs.length === 0 ? (
              <Empty>No visits logged for this day yet.</Empty>
            ) : (
              <LogTable logs={data.logs} onEdit={(log) => openLog({ log, date })} onDelete={setToDelete} />
            )}
          </>
        )}
      </div>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this visit?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.placeName} will be removed from the sheet and your daily totals.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
