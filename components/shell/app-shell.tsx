'use client'

import { BookOpen, ClipboardList, LogOut, Map, MessageCircleHeart, Pause, Play, Sun, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Brand } from '@/components/brand'
import { FieldProvider, useField } from '@/components/field/field-provider'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { formatDuration } from '@/lib/stats'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/app', label: 'Today', icon: Sun },
  { href: '/app/map', label: 'Map', icon: Map },
  { href: '/app/sheet', label: 'Sheet', icon: ClipboardList },
  { href: '/app/review', label: 'Review', icon: BookOpen },
  { href: '/app/coach', label: 'Coach', icon: MessageCircleHeart },
  { href: '/app/team', label: 'Team', icon: Users },
]

function isActive(pathname: string, href: string) {
  return href === '/app' ? pathname === '/app' : pathname.startsWith(href)
}

function TimerChip() {
  const { timer, openLog } = useField()
  if (!timer.running && timer.elapsed === 0) return null
  return (
    <div className="flex items-center gap-1 rounded-full border bg-card py-0.5 pr-0.5 pl-3">
      <span className="font-mono text-sm tabular-nums" aria-label="Interaction timer">
        {formatDuration(timer.elapsed)}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={timer.running ? timer.pause : timer.start}
        aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
      >
        {timer.running ? <Pause /> : <Play />}
      </Button>
      <Button size="sm" className="rounded-full" onClick={() => openLog()}>
        Log
      </Button>
    </div>
  )
}

export function AppShell({ userName, children }: { userName: string; children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()

  async function signOut() {
    await authClient.signOut()
    router.push('/sign-in')
    router.refresh()
  }

  return (
    <FieldProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
            <Link href="/app" aria-label="FieldRoute home">
              <Brand />
            </Link>
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={isActive(pathname, n.href) ? 'page' : undefined}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground',
                    isActive(pathname, n.href) && 'bg-muted font-medium text-foreground',
                  )}
                >
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <TimerChip />
              <span className="hidden text-sm text-muted-foreground lg:inline">{userName}</span>
              <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
                <LogOut />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:pb-12">{children}</main>

        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul className="grid grid-cols-6">
            {NAV.map((n) => {
              const active = isActive(pathname, n.href)
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex flex-col items-center gap-1 py-2 text-xs text-muted-foreground',
                      active && 'font-medium text-primary',
                    )}
                  >
                    <n.icon className="size-5" aria-hidden />
                    {n.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </FieldProvider>
  )
}
