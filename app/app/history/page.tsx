'use client'

import { HistoryView } from '@/components/history/history-view'

export default function HistoryPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">Every day and every zip you&apos;ve worked.</p>
      </div>
      <HistoryView sheetHref={(d) => `/app/sheet?date=${d}`} />
    </main>
  )
}
