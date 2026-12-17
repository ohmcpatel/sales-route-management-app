'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Globe, Loader2, Navigation, Phone, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { appleMapsUrl, fetcher, googleMapsUrl } from '@/lib/client'

type Result = {
  osmId: string
  name: string
  category: string
  address: string | null
  phone: string | null
  website: string | null
  lat: number
  lng: number
}

type SearchResponse = { zip: string; label: string; results: Result[] }

const SUGGESTIONS = ['gas station in 33578', 'auto repair in 33578', 'salon in 33578', 'restaurant in 33578']

function prettyCategory(category: string) {
  const value = category.split('=')[1] ?? category
  return value.replace(/_/g, ' ')
}

export function SearchView() {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState<string | null>(null)
  const { data, error, isLoading } = useSWR<SearchResponse>(
    query ? `/api/search?q=${encodeURIComponent(query)}` : null,
    fetcher,
    { revalidateOnFocus: false, keepPreviousData: false },
  )

  function run(value: string) {
    const v = value.trim()
    if (!v) return
    setInput(v)
    setQuery(v)
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          run(input)
        }}
        className="flex gap-2"
      >
        <label htmlFor="biz-search" className="sr-only">
          Business type and zip code
        </label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="biz-search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="gas station in 33578"
            className="h-11 pl-9"
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        <Button type="submit" className="h-11" disabled={isLoading || !input.trim()}>
          {isLoading ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Search
        </Button>
      </form>

      {!query && (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <Button key={s} variant="outline" size="sm" onClick={() => run(s)}>
              {s}
            </Button>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Searching">
          <p className="text-sm text-muted-foreground">Scanning every business in the zip. The first search for a zip can take 10 to 30 seconds.</p>
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      )}

      {error && !isLoading && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error.message}
        </p>
      )}

      {data && !isLoading && (
        <section aria-live="polite" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-medium">
              {data.results.length} {data.results.length === 1 ? 'result' : 'results'} for{' '}
              <span className="capitalize">{data.label || 'all businesses'}</span> in {data.zip}
            </h2>
            <span className="text-xs text-muted-foreground">Sorted top-left to bottom-right</span>
          </div>

          {data.results.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              Nothing matched. Try a broader word, like &quot;auto&quot; instead of &quot;transmission shop&quot;.
            </p>
          ) : (
            <ol className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
              {data.results.map((r, i) => (
                <li key={r.osmId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 gap-3">
                    <span className="mt-0.5 w-6 shrink-0 text-right font-mono text-xs text-muted-foreground">{i + 1}</span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-pretty">{r.name}</p>
                        <Badge variant="secondary" className="capitalize">
                          {prettyCategory(r.category)}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{r.address ?? 'No street address on the map'}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2 pl-9 sm:pl-0">
                    <Button
                      size="sm"
                      nativeButton={false}
                      render={<a href={appleMapsUrl(r)} target="_blank" rel="noopener noreferrer" />}
                    >
                      <Navigation aria-hidden />
                      Apple Maps
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <a
                          href={googleMapsUrl(r)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Google Maps directions to ${r.name}`}
                        />
                      }
                    >
                      Google
                    </Button>
                    {r.phone && (
                      <Button
                        size="icon-sm"
                        variant="outline"
                        nativeButton={false}
                        render={<a href={`tel:${r.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${r.name}`} />}
                      >
                        <Phone aria-hidden />
                      </Button>
                    )}
                    {r.website && (
                      <Button
                        size="icon-sm"
                        variant="outline"
                        nativeButton={false}
                        render={
                          <a href={r.website} target="_blank" rel="noopener noreferrer" aria-label={`${r.name} website`} />
                        }
                      >
                        <Globe aria-hidden />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  )
}
