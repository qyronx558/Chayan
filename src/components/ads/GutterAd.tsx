import { cn } from "@/lib/utils"
import { NativeAd } from "./NativeAd"

/*
 * Detail pages show the native ad once. Wide screens have room beside the cards;
 * narrower ones get it after the content. The hidden copy never loads.
 * Keep the 1520px breakpoint the same here and in RailAd.
 */

/** Vertical native ad in the empty space right of the cards. The parent must be `relative`. */
export function GutterAd() {
  return (
    <div className="absolute inset-y-0 left-full ml-5 hidden w-[min(300px,calc((100vw-68rem)/2-3.25rem))] min-[1520px]:block">
      <NativeAd variant="plain" className="sticky top-20" />
    </div>
  )
}

export function EndOfContentAd({ className }: { className?: string }) {
  return <NativeAd className={cn("min-[1520px]:hidden", className)} />
}
