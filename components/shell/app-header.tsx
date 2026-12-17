'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { FileSpreadsheet, History, LayoutDashboard, LogOut, MapPinned, MessagesSquare, Search } from 'lucide-react'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/client'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/app/search', label: 'Place search', icon: Search },
  { href: '/app/territories', label: 'Territories', icon: MapPinned },
  { href: '/app/sheet', label: 'Daily sheet', icon: FileSpreadsheet },
  { href: '/app/history', label: 'History', icon: History },
  { href: '/app/coach', label: 'AI coach', icon: MessagesSquare },
]

export function AppHeader({ name, role }: { name: string; role: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const items = role === 'manager' ? [...NAV, { href: '/app/manager', label: 'Manager', icon: LayoutDashboard }] : NAV

  async function signOut() {
    await api('/api/session', { method: 'DELETE' }).catch(() => null)
    router.push('/')
    router.refresh()
  }

  return (
    <header className="sticky top-0 z-[1000] border-b bg-card/95 backdrop-blur print:hidden">
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 md:px-6">
        <Link href="/app" aria-label="FieldRoute home">
          <Brand />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {items.map((item) => {
            const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors',
                  active ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <item.icon className="size-4" aria-hidden />
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="flex items-center gap-2">
          <span className="hidden text-sm text-muted-foreground sm:inline">{name}</span>
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Switch user">
            <LogOut aria-hidden />
          </Button>
        </div>
      </div>
      <nav aria-label="More" className="flex overflow-x-auto border-t md:hidden">
        {items.map((item) => {
          const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-1 flex-col items-center gap-0.5 py-2 text-xs',
                active ? 'font-medium text-primary' : 'text-muted-foreground',
              )}
            >
              <item.icon className="size-4" aria-hidden />
              {item.label.replace('Daily ', '')}
            </Link>
          )
        })}
      </nav>
    </header>
  )
}
