'use client'

import { Check, CornerUpRight, Navigation, Phone, SkipForward, Sparkles, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { appleMapsUrl, googleMapsUrl, type StopRow } from '@/lib/client'
import { cn } from '@/lib/utils'

export function StopCard({
  stop,
  selected,
  isNext,
  readOnly,
  onSelect,
  onComplete,
  onSkip,
  onRestore,
}: {
  stop: StopRow
  selected: boolean
  isNext: boolean
  readOnly?: boolean
  onSelect: () => void
  onComplete: () => void
  onSkip: () => void
  onRestore: () => void
}) {
  const worked = stop.status === 'completed' || stop.status === 'skipped'
  return (
    <li
      id={`stop-${stop.id}`}
      className={cn(
        'flex flex-col gap-3 border-b px-4 py-3 transition-colors',
        selected ? 'bg-accent/70' : 'hover:bg-muted/50',
      )}
    >
      <button type="button" onClick={onSelect} className="flex items-start gap-3 text-left">
        <span
          className={cn(
            'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-medium',
            stop.status === 'completed' && 'bg-done text-primary-foreground',
            stop.status === 'skipped' && 'bg-muted text-muted-foreground',
            stop.status === 'pending' && 'bg-todo text-primary-foreground',
            stop.status === 'disqualified' && 'border border-dashed text-muted-foreground',
          )}
          aria-hidden
        >
          {stop.status === 'completed' ? <Check className="size-3.5" /> : stop.status === 'skipped' ? <SkipForward className="size-3" /> : stop.status === 'pending' ? stop.routeOrder : '-'}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className={cn('truncate font-medium', worked && 'text-muted-foreground')}>{stop.name}</span>
            {isNext && (
              <span className="shrink-0 rounded-sm bg-todo/15 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-todo">
                Next
              </span>
            )}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {[stop.category, stop.address].filter(Boolean).join(' · ') || 'No address on file'}
          </span>
          {stop.aiReason && (
            <span className="mt-1 flex items-start gap-1 text-xs leading-relaxed text-muted-foreground">
              <Sparkles className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden />
              <span>
                {stop.aiScore !== null && <span className="font-mono text-foreground">{stop.aiScore} </span>}
                {stop.aiReason}
              </span>
            </span>
          )}
        </span>
      </button>

      {selected && (
        <div className="flex flex-wrap gap-2 pl-10">
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<a href={appleMapsUrl(stop)} target="_blank" rel="noreferrer" />}
          >
            <Navigation aria-hidden /> Apple Maps
          </Button>
          <Button
            size="sm"
            variant="ghost"
            nativeButton={false}
            render={<a href={googleMapsUrl(stop)} target="_blank" rel="noreferrer" />}
          >
            <CornerUpRight aria-hidden /> Google
          </Button>
          {stop.phone && (
            <Button size="sm" variant="ghost" nativeButton={false} render={<a href={`tel:${stop.phone}`} />}>
              <Phone aria-hidden /> Call
            </Button>
          )}
          {!readOnly && (
            <>
              {stop.status === 'pending' && (
                <>
                  <Button size="sm" variant="ghost" onClick={onSkip}>
                    <SkipForward aria-hidden /> Skip
                  </Button>
                  <Button size="sm" onClick={onComplete} className="bg-done text-primary-foreground hover:bg-done/90">
                    <Check aria-hidden /> Complete
                  </Button>
                </>
              )}
              {stop.status === 'completed' && (
                <Button size="sm" variant="outline" onClick={onComplete}>
                  Edit visit
                </Button>
              )}
              {(stop.status === 'skipped' || stop.status === 'completed') && (
                <Button size="sm" variant="ghost" onClick={onRestore}>
                  <Undo2 aria-hidden /> Back to route
                </Button>
              )}
              {stop.status === 'disqualified' && (
                <Button size="sm" variant="outline" onClick={onRestore}>
                  Add to route anyway
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  )
}
