import { Children, Fragment, isValidElement, type ReactNode } from "react"
import { hasAdAfterRow } from "@/lib/ads/inline"
import { AdSlot } from "./AdSlot"

/** Wrap the `<li>` rows of any list: ads appear between them, also as more rows load. */
export function InlineAds({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children)
  return rows.map((row, index) => (
    <Fragment key={isValidElement(row) ? row.key : index}>
      {row}
      {hasAdAfterRow(index, rows.length) && (
        <li className="col-span-full min-w-0 py-2 empty:hidden max-sm:-mx-2">
          <AdSlot />
        </li>
      )}
    </Fragment>
  ))
}
