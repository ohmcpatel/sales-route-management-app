'use client'

import { useRef, useState } from 'react'
import useSWR from 'swr'
import { toast } from 'sonner'
import { ArrowUp, Check, Loader2, Pencil, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { api, fetcher } from '@/lib/client'
import { cn } from '@/lib/utils'

type Msg = { role: 'user' | 'assistant'; content: string; proposedProfile?: string | null }

const STARTERS = [
  'Would a Mavis Tire with 4 techs on shift be a good fit?',
  'Ask me questions to sharpen who we sell to.',
  'Which kinds of businesses should I skip?',
]

export function CoachView({ canEdit }: { canEdit: boolean }) {
  const { data, mutate } = useSWR<{ profile: string }>('/api/profile', fetcher)
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  async function send(text: string) {
    const content = text.trim()
    if (!content || sending) return
    const next: Msg[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setInput('')
    setSending(true)
    try {
      const r = await api<{ reply: string; proposedProfile: string | null }>('/api/chat', {
        method: 'POST',
        json: { messages: next.map(({ role, content }) => ({ role, content })) },
      })
      setMessages((m) => [...m, { role: 'assistant', content: r.reply, proposedProfile: r.proposedProfile }])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Coach is unavailable')
    } finally {
      setSending(false)
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }))
    }
  }

  async function saveProfile(profile: string) {
    try {
      await api('/api/profile', { method: 'PUT', json: { profile } })
      await mutate({ profile }, { revalidate: false })
      toast.success('Profile saved. New zips will be qualified with it.')
      setEditing(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save profile')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="flex min-h-[520px] flex-col rounded-xl border bg-card" aria-label="Chat with the AI coach">
        <div className="flex-1 overflow-y-auto p-4" aria-live="polite">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col justify-center gap-4 py-8">
              <p className="text-pretty text-center text-sm leading-relaxed text-muted-foreground">
                Ask whether a business is worth a stop, or let the coach interview you to sharpen who counts as qualified.
              </p>
              <div className="flex flex-col items-center gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {messages.map((m, i) => (
                <li key={i} className={cn('flex flex-col gap-2', m.role === 'user' ? 'items-end' : 'items-start')}>
                  <div
                    className={cn(
                      'max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                      m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted',
                    )}
                  >
                    {m.content}
                  </div>
                  {m.proposedProfile && canEdit && (
                    <div className="flex max-w-[85%] flex-col gap-2 rounded-xl border border-primary/30 bg-accent p-3 text-sm text-accent-foreground">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Sparkles className="size-4" aria-hidden /> Suggested profile update
                      </span>
                      <p className="line-clamp-6 whitespace-pre-wrap text-xs leading-relaxed">{m.proposedProfile}</p>
                      <Button size="sm" className="self-start" onClick={() => saveProfile(m.proposedProfile!)}>
                        <Check aria-hidden /> Apply to profile
                      </Button>
                    </div>
                  )}
                </li>
              ))}
              {sending && (
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Thinking...
                </li>
              )}
            </ul>
          )}
          <div ref={endRef} />
        </div>
        <form
          className="flex items-end gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          <Textarea
            aria-label="Message the coach"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault()
                send(input)
              }
            }}
            placeholder="Is a 3-chair barber shop worth a stop?"
            className="max-h-40 min-h-11 flex-1 resize-none"
            maxLength={4000}
          />
          <Button type="submit" size="icon-lg" disabled={sending || !input.trim()} aria-label="Send">
            <ArrowUp aria-hidden />
          </Button>
        </form>
      </section>

      <aside className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby="icp-heading">
        <div className="flex items-center justify-between">
          <h2 id="icp-heading" className="text-sm font-medium">Ideal customer profile</h2>
          {canEdit && !editing && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(data?.profile ?? '')
                setEditing(true)
              }}
            >
              <Pencil aria-hidden /> Edit
            </Button>
          )}
        </div>
        {editing ? (
          <div className="flex flex-col gap-2">
            <Textarea aria-label="Ideal customer profile" value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-80 text-sm leading-relaxed" maxLength={6000} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={() => saveProfile(draft)}>Save</Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{data?.profile ?? 'Loading...'}</p>
        )}
        <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
          {canEdit
            ? 'This profile is what the AI uses to score every business in a new zip.'
            : 'Only the manager can change this profile. The AI uses it to score every business in a new zip.'}
        </p>
      </aside>
    </div>
  )
}
