"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react"
import type { MenuLink, NavMenu } from "@/components/layout/nav-menus"
import { TOUR_MENU_EVENT } from "@/components/onboarding/tour-events"
import { cn } from "@/lib/utils"

/** Long enough that a mouse passing over does not open the panel, or a slip out of it close it. */
const OPEN_DELAY = 150
const CLOSE_DELAY = 300

const COLUMNS: Record<number, string> = { 3: "w-[52rem] grid-cols-3", 4: "w-[66rem] grid-cols-4" }

interface OpenMenu {
  open: string | null
  show: (label: string | null, delay?: number) => void
}

const OpenMenuContext = React.createContext<OpenMenu>({ open: null, show: () => {} })

/** Keeps at most one panel open across the menus inside it. */
export function MegaMenuGroup({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState<string | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = React.useCallback((label: string | null, delay = 0) => {
    clearTimeout(timer.current)
    if (delay) timer.current = setTimeout(() => setOpen(label), delay)
    else setOpen(label)
  }, [])
  React.useEffect(() => () => clearTimeout(timer.current), [])

  // The product tour opens a menu to point at something inside it.
  React.useEffect(() => {
    const onTour = (event: Event) => show((event as CustomEvent<string | null>).detail)
    window.addEventListener(TOUR_MENU_EVENT, onTour)
    return () => window.removeEventListener(TOUR_MENU_EVENT, onTour)
  }, [show])

  const value = React.useMemo(() => ({ open, show }), [open, show])
  return <OpenMenuContext.Provider value={value}>{children}</OpenMenuContext.Provider>
}

/** A header button with a wide panel. Opens on hover, click or Enter; Escape and leaving it close it. */
export function MegaMenu({ menu }: { menu: NavMenu }) {
  const { label, paths, groups, footer } = menu
  const { open, show } = React.useContext(OpenMenuContext)
  const pathname = usePathname()
  const id = React.useId()
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const isOpen = open === label
  const isActive = paths.some((path) => pathname.startsWith(path))
  // A mouse user has often opened the panel by hovering when the click lands. That click must not close it.
  const openedByHover = React.useRef(false)

  function hover(delay: number) {
    openedByHover.current = true
    show(label, open ? 0 : delay)
  }

  function click() {
    show(isOpen && !openedByHover.current ? null : label)
    openedByHover.current = false
  }

  return (
    <div
      onPointerEnter={(event) => event.pointerType === "mouse" && !isOpen && hover(OPEN_DELAY)}
      onPointerMove={(event) => event.pointerType === "mouse" && isOpen && show(label)}
      onPointerLeave={(event) => event.pointerType === "mouse" && show(null, CLOSE_DELAY)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return
        show(null)
        buttonRef.current?.focus()
      }}
      onBlur={(event) => {
        if (isOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) show(null)
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={click}
        className={cn(
          "inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-[0.875rem] font-medium transition-colors",
          isActive || isOpen ? "bg-paper-2 text-foreground" : "text-muted-foreground hover:bg-paper-2 hover:text-foreground"
        )}
      >
        {label}
        <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
      </button>
      {isOpen && (
        <div id={id} className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2">
          <div className="nav-panel" onClick={(event) => (event.target as Element).closest("a") && show(null)}>
            <div className={cn("grid gap-x-3 p-4", COLUMNS[groups.length])}>
              {groups.map(({ title, links }) => (
                <section key={title} aria-label={title} className="min-w-0">
                  <h2 className="px-3 pb-2 pt-1 font-[family-name:var(--font-outlier)] text-[0.8125rem] font-semibold tracking-normal text-muted-foreground">{title}</h2>
                  <ul className="space-y-1">
                    {links.map((link) => (
                      <li key={link.href}>
                        <PanelLink link={link} isCurrent={pathname === link.href} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            {footer && (
              <div className="flex divide-x divide-rule/60 border-t border-rule/60 bg-paper-2">
                {footer.map((link) => (
                  <Link key={link.href} href={link.href} className="flex h-12 flex-1 items-center justify-center gap-1.5 text-[0.875rem] font-semibold text-foreground hover:underline">
                    {link.label}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function PanelLink({ link, isCurrent }: { link: MenuLink; isCurrent: boolean }) {
  const { href, label, description, icon: Icon, tint, newTab, tour } = link
  return (
    <Link href={href} data-tint={tint} data-tour={tour} aria-current={isCurrent ? "page" : undefined} {...(newTab && { target: "_blank", rel: "noopener noreferrer" })} className={cn("nav-link flex items-center gap-3 px-3", description ? "min-h-16 py-2" : "min-h-12 py-1.5")}>
      {Icon && (
        <span className="nav-icon flex h-9 w-9 shrink-0 items-center justify-center">
          <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden />
        </span>
      )}
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-[0.9375rem] font-semibold leading-snug text-foreground">
          {label}
          {newTab && <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="opens in a new tab" />}
        </span>
        {description && <span className="block text-[0.8125rem] leading-snug text-muted-foreground">{description}</span>}
      </span>
    </Link>
  )
}
