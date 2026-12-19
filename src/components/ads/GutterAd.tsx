import { AdSlot } from "./AdSlot"

/** Vertical ad in the empty space right of the cards, on large screens. The parent must be `relative`. */
export function GutterAd() {
  return (
    <div className="absolute inset-y-0 left-full ml-5 hidden w-[min(300px,calc((100vw-68rem)/2-3.25rem))] min-[1520px]:block">
      <AdSlot position="gutter" className="sticky top-20" />
    </div>
  )
}
