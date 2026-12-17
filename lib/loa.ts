export const STAGES = ['visited', 'intro', 'presentation', 'scan', 'download', 'direct_deposit'] as const
export type Stage = (typeof STAGES)[number]

export const STAGE_LABELS: Record<Stage, string> = {
  visited: 'Business visited',
  intro: 'Introduction',
  presentation: 'Presentation',
  scan: 'Scan',
  download: 'Download',
  direct_deposit: 'Direct deposit',
}

export const STAGE_SHORT: Record<Stage, string> = {
  visited: 'Businesses',
  intro: 'Intros',
  presentation: 'Presentations',
  scan: 'Scans',
  download: 'Downloads',
  direct_deposit: 'Direct deposits',
}

export function stageIndex(stage: string | null | undefined) {
  const i = STAGES.indexOf((stage ?? 'visited') as Stage)
  return i < 0 ? 0 : i
}

export type LoaStep = {
  from: Stage
  to: Stage
  fromCount: number
  toCount: number
  /** Share of `from` that reached `to`, 0-1. Null when there is nothing to divide. */
  rate: number | null
  /** How many `from` it takes for one `to` (from ÷ to). */
  perOne: number | null
}

export type Loa = {
  counts: Record<Stage, number>
  steps: LoaStep[]
  /** Businesses ÷ scans: how many visits one scan costs at the current LOA. */
  businessesPerScan: number | null
}

/** A visit counts toward every stage up to the furthest one it reached. */
export function countStages(stages: (string | null | undefined)[]) {
  const counts = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>
  for (const s of stages) {
    const reached = stageIndex(s)
    for (let i = 0; i <= reached; i++) counts[STAGES[i]]++
  }
  return counts
}

export function computeLoa(counts: Record<Stage, number>): Loa {
  const steps = STAGES.slice(1).map((to, i) => {
    const from = STAGES[i]
    const fromCount = counts[from]
    const toCount = counts[to]
    return {
      from,
      to,
      fromCount,
      toCount,
      rate: fromCount ? toCount / fromCount : null,
      perOne: toCount ? fromCount / toCount : null,
    }
  })
  return {
    counts,
    steps,
    businessesPerScan: counts.scan ? counts.visited / counts.scan : null,
  }
}

export function formatRate(rate: number | null) {
  if (rate === null) return '-'
  const pct = rate * 100
  return `${pct >= 10 || pct === 0 ? Math.round(pct) : pct.toFixed(1)}%`
}

export function formatPerOne(n: number | null) {
  if (n === null) return '-'
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}
