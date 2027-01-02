import type { ArticleHeading } from "@/lib/blog-prose"

/** The article's sections. Open beside the text on wide screens, folded above it on small ones. */
export function Contents({ headings, folded = false }: { headings: ArticleHeading[]; folded?: boolean }) {
  const list = (
    <ol>
      {headings.map(({ id, text }) => (
        <li key={id}>
          <a href={`#${id}`}>{text}</a>
        </li>
      ))}
    </ol>
  )
  if (folded) {
    return (
      <details className="qx-contents">
        <summary>In this article</summary>
        {list}
      </details>
    )
  }
  return (
    <nav aria-label="In this article" className="qx-contents">
      <h2>In this article</h2>
      {list}
    </nav>
  )
}
