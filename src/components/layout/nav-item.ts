import { cn } from "@/lib/utils"

/** Look of a main button in the header: `isCurrent` for the page you are on, `isOpen` while its menu is showing. */
export function navItemClass({ isCurrent, isOpen = false }: { isCurrent: boolean; isOpen?: boolean }) {
  return cn(
    "inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[0.9375rem] font-semibold text-foreground transition-colors",
    isCurrent ? "bg-foreground text-background" : isOpen ? "bg-paper-2 text-brick" : "hover:bg-paper-2 hover:text-brick"
  )
}
