import { DailySheetView } from '@/components/sheet/daily-sheet-view'

export default async function SheetPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams
  const initialDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-6 print:p-0">
      <div className="flex flex-col gap-1 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Daily tracking sheet</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Built automatically from every stop you complete. Export it as Excel or print it in the same layout as the paper sheet.
        </p>
      </div>
      <DailySheetView initialDate={initialDate} />
    </main>
  )
}
