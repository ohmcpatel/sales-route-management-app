'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const STEPS = [
  'We pull the zip boundary and every mapped business inside it.',
  'AI checks each one against your ideal customer profile.',
  'Qualified stops are ordered top-left to bottom-right, row by row.',
]

export function ZipStart({ onStart, busy }: { onStart: (zip: string) => Promise<void>; busy: boolean }) {
  const [zip, setZip] = useState('')

  return (
    <div className="flex flex-1 items-center justify-center px-5 py-12">
      <div className="flex w-full max-w-lg flex-col gap-8">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">New territory</p>
          <h1 className="text-balance text-3xl font-semibold tracking-tight">Which zip are you working?</h1>
          <p className="text-pretty leading-relaxed text-muted-foreground">
            One zip at a time. Finish or close it before starting the next.
          </p>
        </div>

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (/^\d{5}$/.test(zip)) onStart(zip)
          }}
        >
          <Label htmlFor="zip">Zip code</Label>
          <div className="flex gap-2">
            <Input
              id="zip"
              inputMode="numeric"
              autoComplete="postal-code"
              pattern="\d{5}"
              maxLength={5}
              value={zip}
              onChange={(e) => setZip(e.target.value.replace(/\D/g, ''))}
              placeholder="33578"
              className="h-12 flex-1 font-mono text-xl tracking-[0.3em]"
              disabled={busy}
            />
            <Button type="submit" className="h-12 px-5" disabled={busy || zip.length !== 5}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRight aria-hidden />}
              {busy ? 'Mapping...' : 'Build route'}
            </Button>
          </div>
        </form>

        <ol className="flex flex-col gap-3 border-t pt-6">
          {STEPS.map((s, i) => (
            <li key={s} className="flex gap-3 text-sm leading-relaxed text-muted-foreground">
              <span className="font-mono text-xs text-primary">{i + 1}.</span>
              {s}
            </li>
          ))}
        </ol>
        <p className="text-sm text-muted-foreground">
          Want to change which businesses count as qualified?{' '}
          <Link href="/app/coach" className="font-medium text-primary underline-offset-4 hover:underline">
            Talk to the AI coach
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
