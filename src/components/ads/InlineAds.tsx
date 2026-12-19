"use client"

import { Children, Fragment, isValidElement, type ReactNode } from "react"
import { hasAdAfterRow } from "@/lib/ads/inline"
import { AdSlot } from "./AdSlot"
import { useAdsSettings } from "./use-ads-settings"

/** Wrap the `<li>` rows of any list: ads appear between them, also as more rows load. */
export function InlineAds({ children }: { children: ReactNode }) {
  const { listFrequency } = useAdsSettings().settings
  const rows = Children.toArray(children)
  return rows.map((row, index) => (
    <Fragment key={isValidElement(row) ? row.key : index}>
      {row}
      {hasAdAfterRow(index, rows.length, listFrequency) && (
        <li className="col-span-full min-w-0 empty:hidden max-sm:-mx-2">
          <AdSlot position="rows" className="py-2" />
        </li>
      )}
    </Fragment>
  ))
}
