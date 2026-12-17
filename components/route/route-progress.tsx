import { progressColor } from '@/lib/client'
import { cn } from '@/lib/utils'

/** The signature element: a route bar that shifts from red to green as stops get worked. */
export function RouteProgress({
  done,
  total,
  className,
  showLabel = true,
}: {
  done: number
  total: number
  className?: string
  showLabel?: boolean
}) {
  const pct = total > 0 ? done / total : 0
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div
        className="relative h-2 flex-1 overflow-hidden rounded-full bg-todo/15"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={`${done} of ${total} stops worked`}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-all duration-700"
          style={{ width: `${Math.max(pct * 100, total > 0 ? 2 : 0)}%`, background: progressColor(pct) }}
        />
      </div>
      {showLabel && (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {done}/{total}
        </span>
      )}
    </div>
  )
}
