'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { FieldLog } from '@/lib/db/schema'
import { LogDialog } from './log-dialog'

export type LogPrefill = {
  placeId?: string | null
  placeName?: string
  date?: string
  log?: FieldLog
}

type Timer = {
  running: boolean
  elapsed: number
  start: () => void
  pause: () => void
  reset: () => void
}

type FieldCtx = { timer: Timer; openLog: (prefill?: LogPrefill) => void }

const Ctx = createContext<FieldCtx | null>(null)

export function useField() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useField must be used inside FieldProvider')
  return ctx
}

export function FieldProvider({ children }: { children: React.ReactNode }) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [banked, setBanked] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [dialog, setDialog] = useState<{ open: boolean; prefill: LogPrefill; key: number }>({
    open: false,
    prefill: {},
    key: 0,
  })

  useEffect(() => {
    if (startedAt === null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [startedAt])

  const running = startedAt !== null
  const elapsed = Math.floor((banked + (running ? Math.max(0, now - startedAt) : 0)) / 1000)

  const start = useCallback(() => {
    const t = Date.now()
    setNow(t)
    setStartedAt((s) => s ?? t)
  }, [])
  const pause = useCallback(() => {
    setStartedAt((s) => {
      if (s !== null) setBanked((b) => b + (Date.now() - s))
      return null
    })
  }, [])
  const reset = useCallback(() => {
    setStartedAt(null)
    setBanked(0)
  }, [])

  const openLog = useCallback((prefill: LogPrefill = {}) => {
    setDialog((d) => ({ open: true, prefill, key: d.key + 1 }))
  }, [])

  const value = useMemo(
    () => ({ timer: { running, elapsed, start, pause, reset }, openLog }),
    [running, elapsed, start, pause, reset, openLog],
  )

  return (
    <Ctx.Provider value={value}>
      {children}
      <LogDialog
        key={dialog.key}
        open={dialog.open}
        prefill={dialog.prefill}
        timerSeconds={elapsed}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        onSavedNew={() => {
          pause()
          reset()
        }}
      />
    </Ctx.Provider>
  )
}
