import { cn, formatDate } from "@/lib/utils"
import type { KindStyle } from "@/components/updates/kinds"

/** Coloured square that says what an item is: its date when it has one, else its icon. */
export function KindTile({ kind, date, className }: { kind: KindStyle; date?: string | null; className?: string }) {
  const { icon: Icon, tint } = kind
  return (
    <span data-tint={tint} aria-hidden className={cn("cj-tint flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[14px] border leading-none", className)}>
      {date ? (
        <>
          <span className="text-xs font-semibold">{formatDate(date, "MMM")}</span>
          <span className="mt-1 text-xl font-bold tabular-nums">{formatDate(date, "d")}</span>
        </>
      ) : (
        <Icon className="h-6 w-6" strokeWidth={1.75} />
      )}
    </span>
  )
}
