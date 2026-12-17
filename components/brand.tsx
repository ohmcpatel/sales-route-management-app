import { cn } from '@/lib/utils'

export function Brand({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span aria-hidden className="flex size-7 items-center justify-center rounded-md bg-primary">
        <span className="flex gap-0.5">
          <span className="size-1.5 rounded-full bg-done" />
          <span className="size-1.5 rounded-full bg-primary-foreground/80" />
          <span className="size-1.5 rounded-full bg-todo" />
        </span>
      </span>
      <span className="text-sm font-semibold tracking-tight">FieldRoute</span>
    </div>
  )
}
