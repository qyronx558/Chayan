import { PAGE_TYPES, type PageType, type Position } from "@/lib/ads/catalog"
import { OFF, type PagePlacements } from "@/lib/ads/settings"
import { cn } from "@/lib/utils"

interface PageMapProps {
  page: PageType
  placements: PagePlacements
}

/** A small sketch of the page. Numbers match the list of positions beside it. */
export function PageMap({ page, placements }: PageMapProps) {
  const positions: readonly Position[] = PAGE_TYPES[page].positions
  const spot = (position: Position, className?: string) => {
    const placement = placements[position]
    const isOn = Boolean(placement && Object.values(placement).some((id) => id !== OFF))
    return <Spot number={positions.indexOf(position) + 1} isOn={isOn} className={className} />
  }

  return (
    <div aria-hidden className="max-xl:hidden">
      <p className="mb-2 text-xs text-muted-foreground">Where each number is on the page</p>
      <div className="space-y-1.5 border border-rule-2 bg-paper-2 p-2">
        <Block className="h-4" />
        {positions.includes("content") ? (
          <>
            <div className="flex gap-1.5">
              <div className="flex-[3] space-y-1.5">
                <Block className="h-14" />
                {spot("content", "h-9")}
                <Block className="h-16" />
              </div>
              {positions.includes("side") && (
                <div className="flex-[2] space-y-1.5">
                  <Block className="h-14" />
                  {spot("side", "h-14")}
                </div>
              )}
              {positions.includes("gutter") && <div className="flex-1">{spot("gutter", "h-32")}</div>}
            </div>
            {spot("end", "h-9")}
            <Block className="h-8" />
          </>
        ) : positions.includes("rows") || positions.includes("sections") ? (
          <>
            <Block className="h-9" />
            <Block className="h-9" />
            {spot(positions.includes("rows") ? "rows" : "sections", "h-7")}
            <Block className="h-9" />
            <Block className="h-9" />
          </>
        ) : positions.includes("homeUpper") ? (
          <>
            <Block className="h-16" />
            {spot("homeUpper", "h-7")}
            <Block className="h-12" />
            {spot("homeLower", "h-7")}
            <Block className="h-9" />
          </>
        ) : (
          <Block className="h-32" />
        )}
        {spot("footer", "h-7")}
        <div className="h-5 bg-foreground" />
      </div>
    </div>
  )
}

function Block({ className }: { className: string }) {
  return <div className={cn("border border-rule bg-background", className)} />
}

function Spot({ number, isOn, className }: { number: number; isOn: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center justify-center border-2 text-xs font-bold tabular-nums",
        isOn ? "border-brick bg-ap-bad-soft text-brick" : "border-dashed border-rule-2 text-muted-foreground",
        className
      )}
    >
      {isOn ? number : `${number} off`}
    </div>
  )
}
