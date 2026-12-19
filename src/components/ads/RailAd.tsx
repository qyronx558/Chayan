import { AdSlot } from "./AdSlot"

/**
 * Ad inside the side column, for laptops only: phones stack that column, and
 * wide screens have GutterAd beside it instead.
 */
export function RailAd() {
  return <AdSlot format="box" className="max-lg:hidden min-[1520px]:hidden" />
}
