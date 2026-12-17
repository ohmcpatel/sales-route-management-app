import { CoachView } from '@/components/coach/coach-view'
import { getSession } from '@/lib/session'

export default async function CoachPage() {
  const session = await getSession()
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">AI qualification coach</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Teach the AI what a qualified business looks like, or ask it about a specific stop.
        </p>
      </div>
      <CoachView canEdit={Boolean(session?.managerUnlocked)} />
    </main>
  )
}
