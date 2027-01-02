"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react"
import { MenuAnchor } from "@/components/layout/MenuAnchor"
import { navItemClass } from "@/components/layout/nav-item"
import type { MenuLink, NavMenu } from "@/components/layout/nav-menus"
import { TOUR_MENU_EVENT } from "@/components/onboarding/tour-events"
import { quickxLinkProps } from "@/lib/quickx/brand"
import { cn } from "@/lib/utils"

/** Long enough that a mouse passing over does not open the panel, or a slip out of it close it. */
const OPEN_DELAY = 150
const CLOSE_DELAY = 300

const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" }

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
  const { label, paths, groups, places, footer } = menu
  const { open, show } = React.useContext(OpenMenuContext)
  const pathname = usePathname()
  const id = React.useId()
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const isOpen = open === label
  const isActive = paths.some((path) => pathname.startsWith(path))
  // A mouse user has often opened the panel by hovering when the click lands. That click must not close it.
  const openedByHover = React.useRef(false)

  // Listens on the page because Safari does not focus a button when it is clicked.
  React.useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      show(null)
      buttonRef.current?.focus()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [isOpen, show])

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
        className={navItemClass({ isCurrent: isActive, isOpen })}
      >
        {label}
        <ChevronDown strokeWidth={2.5} className={cn("h-4 w-4 transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
      </button>
      {isOpen && (
        <div id={id} className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2">
          <div className="nav-panel" onClick={(event) => (event.target as Element).closest("a") && show(null)}>
            <div className="grid w-[56rem] grid-cols-4 gap-x-2 p-3">
              {groups.map(({ title, links }) => (
                <section key={title} aria-label={title} className="min-w-0">
                  <h2 className="px-3 pb-2 pt-1 font-[family-name:var(--font-outlier)] text-[0.8125rem] font-semibold tracking-normal text-muted-foreground">{title}</h2>
                  <ul>
                    {links.map((link) => (
                      <li key={link.href}>
                        <PanelLink link={link} isCurrent={pathname === link.href} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            {places && (
              <section aria-label={places.title} className="border-t border-rule/60 p-3">
                <div className="flex items-center justify-between px-3 pb-1 pt-1">
                  <h2 className="font-[family-name:var(--font-outlier)] text-[0.8125rem] font-semibold tracking-normal text-muted-foreground">{places.title}</h2>
                  <MenuAnchor prefetch={false} href={places.all.href} className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-foreground hover:underline">
                    {places.all.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </MenuAnchor>
                </div>
                <ul className="grid grid-cols-4 gap-x-2">
                  {places.links.map((link) => (
                    <li key={link.href}>
                      <MenuAnchor prefetch={false} href={link.href} className="nav-link flex min-h-9 items-center px-3 text-[0.875rem] font-medium leading-snug text-foreground">
                        {link.label}
                      </MenuAnchor>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {footer && (
              <div className="flex divide-x divide-rule/60 border-t border-rule/60 bg-paper-2">
                {footer.map((link) => (
                  <MenuAnchor key={link.href} href={link.href} {...(link.newTab && NEW_TAB)} className="flex h-12 flex-1 items-center justify-center gap-1.5 text-[0.875rem] font-semibold text-foreground hover:underline">
                    {link.label}
                    {link.newTab ? <ArrowUpRight className="h-4 w-4" aria-label="opens in a new tab" /> : <ArrowRight className="h-4 w-4" aria-hidden />}
                  </MenuAnchor>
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
  const { href, label, icon: Icon, tour } = link
  return (
    <MenuAnchor prefetch={false} href={href} {...quickxLinkProps(href)} data-tour={tour} aria-current={isCurrent ? "page" : undefined} className="nav-link flex min-h-9 items-center gap-2.5 px-3 text-[0.875rem] font-medium leading-snug text-foreground">
      {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
      {label}
    </MenuAnchor>
  )
}
