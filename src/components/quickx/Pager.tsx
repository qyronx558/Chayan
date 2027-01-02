import Link from "next/link"

interface PagerProps {
  page: number
  pages: number
  urlOf: (page: number) => string
}

/** Real links to older pages, so readers and search engines can reach every story. */
export function Pager({ page, pages, urlOf }: PagerProps) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Pages" className="qx-pager">
      {page > 1 ? (
        <Link prefetch={false} href={urlOf(page - 1)} rel="prev" className="qx-btn">
          Newer stories
        </Link>
      ) : (
        <span />
      )}
      <p>
        Page {page} of {pages}
      </p>
      {page < pages ? (
        <Link prefetch={false} href={urlOf(page + 1)} rel="next" className="qx-btn">
          Older stories
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
