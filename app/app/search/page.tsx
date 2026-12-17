import { SearchView } from '@/components/search/search-view'

export default function SearchPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Business search</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {'Search any business type in any zip, like "gas station in 33578" or "auto repair 33511".'}
        </p>
      </div>
      <SearchView />
    </main>
  )
}
