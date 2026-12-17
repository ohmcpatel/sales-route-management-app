'use client'

import { useEffect, useRef, useState } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import { ArrowUp, Square } from 'lucide-react'
import { PageHeader } from '@/components/field/widgets'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { todayLocal } from '@/lib/stats'
import { cn } from '@/lib/utils'

const STARTERS = [
  'I just got 5 nos in a row. Help me reset.',
  'How do I get past the front desk to the owner?',
  'They said "we already have a provider". What do I say?',
  'Give me a 15-second opener for a small office.',
]

export function CoachView() {
  const [input, setInput] = useState('')
  const { messages, sendMessage, status, stop, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  })
  const endRef = useRef<HTMLDivElement>(null)
  const busy = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  function send(text: string) {
    const t = text.trim()
    if (!t || busy) return
    sendMessage({ text: t }, { body: { date: todayLocal() } })
    setInput('')
  }

  return (
    <div className="flex h-[calc(100dvh-10rem)] flex-col md:h-[calc(100dvh-6rem)]">
      <PageHeader title="Coach" description="Rally knows your numbers for today. Vent, ask for a line, or get a reset between doors." />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border bg-card" aria-live="polite">
        {messages.length === 0 ? (
          <div className="m-auto flex max-w-md flex-col gap-4 p-6 text-center">
            <p className="text-sm leading-relaxed text-muted-foreground">Rough door? Big win? Tell your coach.</p>
            <div className="flex flex-col gap-2">
              {STARTERS.map((s) => (
                <Button key={s} variant="outline" className="h-auto justify-start py-2.5 text-left whitespace-normal" onClick={() => send(s)}>
                  {s}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-4 p-4 md:p-6">
            {messages.map((m) => (
              <li key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
                    m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
                  )}
                >
                  <span className="sr-only">{m.role === 'user' ? 'You: ' : 'Coach: '}</span>
                  {m.parts.map((p, i) => (p.type === 'text' ? <span key={i}>{p.text}</span> : null))}
                </div>
              </li>
            ))}
            {status === 'submitted' && (
              <li className="text-sm text-muted-foreground" aria-label="Coach is typing">
                Rally is thinking...
              </li>
            )}
            <div ref={endRef} />
          </ul>
        )}
      </div>

      {error && <p className="mt-2 text-sm text-destructive">The coach could not reply. Try again in a moment.</p>}

      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        <label htmlFor="coach-input" className="sr-only">
          Message your coach
        </label>
        <Textarea
          id="coach-input"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              e.preventDefault()
              send(input)
            }
          }}
          placeholder="Tell your coach how it's going..."
          className="max-h-40 min-h-11 resize-none"
        />
        {busy ? (
          <Button type="button" size="icon" variant="secondary" onClick={() => stop()} aria-label="Stop reply" className="size-11">
            <Square />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!input.trim()} aria-label="Send" className="size-11">
            <ArrowUp />
          </Button>
        )}
      </form>
    </div>
  )
}
