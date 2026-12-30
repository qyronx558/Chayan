import { FILM_CREDITS } from "@/lib/tools/dowry-film"

/** The licences ask for the maker, the source, the licence and a note of what was changed. */
export function FilmCredits() {
  return (
    <details className="mt-3 text-sm text-muted-foreground">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">Film and music credits</summary>
      <p>The people in these clips have no connection to dowry or to any crime. The story and the captions are made up.</p>
      <ul className="mt-2 space-y-1.5">
        {FILM_CREDITS.map(({ part, title, maker, sourceUrl, licence, licenceUrl }) => (
          <li key={sourceUrl}>
            {part}:{" "}
            <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {title}
            </a>{" "}
            by {maker},{" "}
            <a href={licenceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {licence}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2">We cut, cropped and joined the clips, and changed their colour and volume. Our edit of the CC BY-SA clips is shared under CC BY-SA 4.0.</p>
    </details>
  )
}
