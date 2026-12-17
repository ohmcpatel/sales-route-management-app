'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import useSWR from 'swr'
import { LogTable } from '@/components/field/log-table'
import { DateNav, Empty, GoalTally, PageHeader } from '@/components/field/widgets'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fetcher, type DayData } from '@/lib/api'
import { todayLocal } from '@/lib/stats'

type MemberDay = DayData & { person: { name: string; email: string } }

export function MemberView({ userId, initialDate }: { userId: string; initialDate?: string }) {
  const [date, setDate] = useState(initialDate ?? todayLocal())
  const { data, error } = useSWR<MemberDay>(`/api/team/members/${userId}?date=${date}`, fetcher)

  if (error) {
    return <Empty>{(error as Error).message}</Empty>
  }

  return (
    <>
      <Link href="/app/team" className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'mb-2 -ml-2' })}>
        <ArrowLeft />
        Team
      </Link>
      <PageHeader title={data?.person.name ?? 'Loading...'} description={data?.person.email}>
        <DateNav date={date} onChange={setDate} />
      </PageHeader>

      {!data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <div className="flex flex-col gap-6">
          <GoalTally stats={data.stats} goals={data.goals} />

          <section aria-labelledby="review-heading" className="flex flex-col gap-3 rounded-xl border bg-card p-5 md:p-6">
            <h2 id="review-heading" className="font-medium">
              End-of-day review
            </h2>
            {data.report ? (
              <dl className="grid gap-4 md:grid-cols-3">
                {[
                  { label: 'Went well', value: data.report.wentWell },
                  { label: 'Could be better', value: data.report.improve },
                  { label: 'Goals for tomorrow', value: data.report.goalsTomorrow },
                ].map((i) => (
                  <div key={i.label} className="flex flex-col gap-1">
                    <dt className="text-xs text-muted-foreground">{i.label}</dt>
                    <dd className="text-sm leading-relaxed whitespace-pre-wrap">{i.value || '-'}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">No review submitted for this day.</p>
            )}
          </section>

          {data.logs.length === 0 ? <Empty>No visits logged this day.</Empty> : <LogTable logs={data.logs} />}
        </div>
      )}
    </>
  )
}
