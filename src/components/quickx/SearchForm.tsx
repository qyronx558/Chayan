import { Search } from "lucide-react"
import { blogUrl, QUICKX } from "@/lib/quickx/brand"

interface SearchFormProps {
  id: string
  query?: string
  className?: string
}

/** A plain form, so search also works before the page's scripts have loaded. */
export function SearchForm({ id, query, className }: SearchFormProps) {
  return (
    <form action={blogUrl("/search")} role="search" className={`qx-search ${className ?? ""}`}>
      <label htmlFor={id} className="sr-only">
        Search {QUICKX.name}
      </label>
      <input id={id} name="q" type="search" defaultValue={query} placeholder="Search articles" maxLength={100} required />
      <button type="submit" aria-label="Search">
        <Search className="h-5 w-5" aria-hidden />
      </button>
    </form>
  )
}
