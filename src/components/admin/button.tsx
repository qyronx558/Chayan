"use client"

import { forwardRef, type ButtonHTMLAttributes } from "react"
import { Slot } from "@radix-ui/react-slot"
import { cn } from "@/lib/utils"

/**
 * The admin console's button: the SEO desk's Newsprint button (ink fill, square,
 * Zilla Slab bold, clear outline for focus). Same API as ui/button, plus `success`.
 * Shared by every admin page so the whole console reads as one desk.
 */

// ── Buttons ───────────────────────────────────────────────────────────────────

type Variant = "default" | "secondary" | "outline" | "ghost" | "destructive" | "success" | "link"
type Size = "default" | "sm" | "lg" | "icon"

const VARIANT: Record<Variant, string> = {
  default: "border-2 border-foreground bg-foreground text-background hover:bg-ink-2 hover:border-ink-2",
  secondary: "border-2 border-foreground bg-background text-foreground hover:bg-paper-2",
  outline: "border border-rule-2 bg-background text-foreground hover:border-foreground hover:bg-paper-2",
  ghost: "text-foreground underline-offset-4 hover:bg-paper-2",
  destructive: "border-2 border-brick bg-brick text-brick-ink hover:brightness-110",
  success: "border-2 border-ap-good bg-ap-good text-background hover:brightness-110",
  link: "h-auto px-0 font-semibold text-foreground underline decoration-rule-2 underline-offset-4 hover:decoration-brick hover:text-brick",
}
const SIZE: Record<Size, string> = {
  default: "h-11 gap-2 px-5 text-[16px]",
  sm: "h-10 gap-1.5 px-4 text-[15px]",
  lg: "h-12 gap-2 px-6 text-[17px]",
  icon: "h-10 w-10",
}

export interface ApButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  asChild?: boolean
}

/** Same API as ui/button, drawn in the workspace style. */
export const Button = forwardRef<HTMLButtonElement, ApButtonProps>(({ className, variant = "default", size = "default", asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      ref={ref}
      className={cn(
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-display font-bold tracking-[0.005em] transition-[background-color,border-color,color,filter] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:pointer-events-none disabled:opacity-45 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        VARIANT[variant],
        variant !== "link" && SIZE[size],
        className
      )}
      {...props}
    />
  )
})
Button.displayName = "ApButton"
