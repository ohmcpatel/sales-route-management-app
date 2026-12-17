'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BellRing, Building2, LayoutDashboard, Map, PlusCircle } from 'lucide-react'
import { usePendingVisits, useQueueSync } from '@/lib/ft-client'
import { cn } from '@/lib/utils'

const ITEMS = [
  { href: '/app', label: 'Map', icon: Map },
  { href: '/app/businesses', label: 'Businesses', icon: Building2 },
  { href: '/app?log=1', label: 'Add Visit', icon: PlusCircle },
  { href: '/app/follow-ups', label: 'Follow-Ups', icon: BellRing },
  { href: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
]

export function BottomNav() {
  const pathname = usePathname()
  const pending = usePendingVisits()
  useQueueSync()

  return (
    <>
      {pending.length ? (
        <p role="status" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[1100] bg-primary px-4 py-1.5 text-center text-xs font-medium text-primary-foreground">
          {pending.length} visit{pending.length === 1 ? '' : 's'} waiting to sync. Saved on this phone.
        </p>
      ) : null}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-[1100] flex border-t bg-card pb-[env(safe-area-inset-bottom)] print:hidden"
      >
        {ITEMS.map((item) => {
          const base = item.href.split('?')[0]
          const active = item.href.includes('?') ? false : base === '/app' ? pathname === '/app' : pathname.startsWith(base)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <item.icon className={cn('size-6', item.label === 'Add Visit' && 'text-primary')} aria-hidden />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
