"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Building2,
  CalendarDays,
  Landmark,
  Search,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react"
import { LogoMark } from "@/components/layout/LogoSmall"
import { cn } from "@/lib/utils"
import { OPEN_TOUR_EVENT, TOUR_MENU_EVENT } from "./tour-events"
import "@/app/landing.css"

/**
 * A guided tour over the real page: the spotlight glides from one part of
 * the header (or the phone's bottom bar) to the next, with a short note
 * beside each. It works on every page, because it only points at things that
 * are on every page. Opens once by itself on a first visit to the home page,
 * and from "Take a quick tour" in the footer.
 *
 * Parts are found by their `data-tour` names; the first one visible on this
 * screen size wins, so desktop and phone can point at different things.
 */

const SEEN_KEY = "ChayanJobs_tour_v4_seen"

interface Step {
  id: string
  icon: LucideIcon
  /** The section's colour everywhere on the site. */
  tint: string
  title: string
  text: string
  /** `data-tour` names to point at, best first. "menu" is the phone menu button. */
  targets: string[]
  /** A header menu to open first, on screens that show the header menus. */
  menu?: "Jobs" | "More"
}

const STEPS: Step[] = [
  {
    id: "search",
    icon: Search,
    tint: "teal",
    title: "Search everything",
    text: "Find any job, exam, result or admit card by name. Press Ctrl K on any page to jump here.",
    targets: ["search"],
  },
  {
    id: "government",
    icon: Landmark,
    tint: "blue",
    title: "Government jobs",
    text: "Central and state vacancies from the official notice, with last date, fee and eligibility.",
    targets: ["gov-jobs", "menu"],
    menu: "Jobs",
  },
  {
    id: "private",
    icon: Building2,
    tint: "violet",
    title: "Private jobs",
    text: "Openings from verified companies, including fresher, remote and walk-in jobs.",
    targets: ["private-jobs", "menu"],
    menu: "Jobs",
  },
  {
    id: "updates",
    icon: Award,
    tint: "green",
    title: "Results and admit cards",
    text: "Results, admit cards and answer keys, as soon as they are out.",
    targets: ["updates", "menu"],
  },
  {
    id: "calendar",
    icon: CalendarDays,
    tint: "amber",
    title: "Exam calendar",
    text: "Every last date, exam and result date in one calendar, so nothing slips by.",
    targets: ["calendar", "menu"],
    menu: "More",
  },
  {
    id: "alerts",
    icon: Bell,
    tint: "rose",
    title: "Notifications",
    text: "New jobs and updates for what you follow show up here.",
    targets: ["bell"],
  },
  {
    id: "account",
    icon: UserRound,
    tint: "teal",
    title: "Your account",
    text: "Your saved jobs, applications and alert settings, for government and private jobs alike.",
    targets: ["account"],
  },
]

/** Step 0 is the welcome, then STEPS, then the finish. */
const FINISH = STEPS.length + 1
const GAP = 14
const EDGE = 12
const PAD = 6

interface Box {
  top: number
  left: number
  width: number
  height: number
}

/** Boxes of an element; `display: contents` wrappers lend their children's. */
function boxesOf(el: Element): DOMRect[] {
  if (getComputedStyle(el).display === "contents") return [...el.children].flatMap(boxesOf)
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 ? [r] : []
}

function findTarget(names: string[]): { name: string; box: Box } | null {
  for (const name of names) {
    const boxes = [...document.querySelectorAll(`[data-tour="${name}"]`)].flatMap(boxesOf)
    if (!boxes.length) continue
    const top = Math.min(...boxes.map((b) => b.top))
    const left = Math.min(...boxes.map((b) => b.left))
    const bottom = Math.max(...boxes.map((b) => b.bottom))
    const right = Math.max(...boxes.map((b) => b.right))
    return { name, box: { top, left, width: right - left, height: bottom - top } }
  }
  return null
}

const headerMenusShown = () => {
  const nav = document.querySelector('header nav[aria-label="Main"]')
  return !!nav && nav.getBoundingClientRect().width > 0
}

const openMenu = (label: string | null) => window.dispatchEvent(new CustomEvent(TOUR_MENU_EVENT, { detail: label }))

export function ProductTour() {
  const pathname = usePathname()
  const { status } = useSession()
  const reduceMotion = useReducedMotion()
  const [active, setActive] = useState(false)
  const [index, setIndex] = useState(0)
  const [target, setTarget] = useState<{ name: string; box: Box } | null>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [cardHeight, setCardHeight] = useState(220)
  const cardRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const step = index > 0 && index < FINISH ? STEPS[index - 1] : null
  const signedOut = status === "unauthenticated"

  const start = useCallback(() => {
    setIndex(0)
    setTarget(null)
    setViewport({ width: window.innerWidth, height: window.innerHeight })
    setActive(true)
  }, [])

  const close = useCallback(() => {
    setActive(false)
    openMenu(null)
    try {
      localStorage.setItem(SEEN_KEY, "1")
    } catch {
      // Private browsing: it may open again next time, which is fine.
    }
  }, [])

  // Once, on a first visit to the home page; and whenever ?tour=1 is in the address.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get("tour") === "1") {
        params.delete("tour")
        window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params}` : ""}`)
        timer = setTimeout(start, 400)
      } else if (pathname === "/" && !localStorage.getItem(SEEN_KEY)) {
        timer = setTimeout(start, 1500)
      }
    } catch {
      // No storage: never open by itself.
    }
    return () => clearTimeout(timer)
  }, [pathname, start])

  useEffect(() => {
    window.addEventListener(OPEN_TOUR_EVENT, start)
    return () => window.removeEventListener(OPEN_TOUR_EVENT, start)
  }, [start])

  // Find what this step points at, opening its menu first when there is one.
  useEffect(() => {
    if (!active) return
    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))

    const locate = () => {
      if (cancelled) return
      setViewport({ width: window.innerWidth, height: window.innerHeight })
      setTarget(step ? findTarget(step.targets) : null)
    }

    if (step?.menu && headerMenusShown()) {
      openMenu(step.menu)
      later(180, locate)
    } else {
      openMenu(null)
      const found = step && findTarget(step.targets)
      const el = found && document.querySelector(`[data-tour="${found.name}"]`)
      if (found && el && (found.box.top < 0 || found.box.top + found.box.height > window.innerHeight)) {
        el.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" })
        later(400, locate)
      } else later(0, locate)
    }

    const onChange = () => locate()
    window.addEventListener("resize", onChange)
    window.addEventListener("scroll", onChange, { passive: true })
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      window.removeEventListener("resize", onChange)
      window.removeEventListener("scroll", onChange)
    }
  }, [active, step, reduceMotion])

  // Keyboard: arrows move, Escape ends.
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close()
      else if (e.key === "ArrowRight") setIndex((i) => Math.min(FINISH, i + 1))
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [active, close])

  // The card's height decides whether it fits above or below the spotlight.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!active || !card) return
    const observer = new ResizeObserver(() => setCardHeight(card.offsetHeight))
    observer.observe(card)
    return () => observer.disconnect()
  }, [active])

  // Focus the card, so screen readers read each step and Tab reaches its buttons.
  useEffect(() => {
    if (active) panelRef.current?.focus({ preventScroll: true })
  }, [active, index])

  // Nothing else floats over the page while the tour runs.
  useEffect(() => {
    if (!active) return
    document.documentElement.dataset.tour = "on"
    return () => {
      delete document.documentElement.dataset.tour
    }
  }, [active])

  if (!active) return null

  const { width: vw, height: vh } = viewport
  const cardWidth = Math.min(step ? 340 : 380, vw - EDGE * 2)
  const box = step ? target?.box : null

  // Spotlight: around the target, or shrunk to the middle when there is none.
  const spot = box
    ? { top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }
    : { top: vh / 2, left: vw / 2, width: 0, height: 0 }

  // Card: below the spotlight, else above, else at the bottom of the screen.
  let cardTop = (vh - cardHeight) / 2
  let arrow: "top" | "bottom" | null = null
  if (box) {
    const below = spot.top + spot.height + GAP
    const above = spot.top - GAP - cardHeight
    if (below + cardHeight <= vh - EDGE) {
      cardTop = below
      arrow = "top"
    } else if (above >= EDGE) {
      cardTop = above
      arrow = "bottom"
    } else cardTop = vh - cardHeight - EDGE
  }
  const centreX = box ? box.left + box.width / 2 : vw / 2
  const cardLeft = Math.min(Math.max(centreX - cardWidth / 2, EDGE), vw - cardWidth - EDGE)
  const arrowX = Math.min(Math.max(centreX - cardLeft, 22), cardWidth - 22)

  const spring = reduceMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 260, damping: 30 }
  const inMenu = target?.name === "menu" && step?.targets[0] !== "menu"

  return (
    <div className="cj-home fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* Catches clicks so the page stays still while the tour runs. */}
      <div className="absolute inset-0" />

      <motion.div
        aria-hidden
        className="pointer-events-none absolute rounded-[14px]"
        initial={{ ...spot, opacity: 0 }}
        animate={{ ...spot, opacity: 1 }}
        transition={spring}
        style={{ boxShadow: "0 0 0 9999px rgb(20 16 12 / 0.58)" }}
      >
        {box && (
          <>
            <span className="absolute inset-0 rounded-[14px] ring-2 ring-white/90" />
            {!reduceMotion && (
              <motion.span
                key={step?.id}
                className="absolute inset-0 rounded-[14px] ring-2 ring-white"
                initial={{ opacity: 0.8, scale: 1 }}
                animate={{ opacity: 0, scale: 1.15 }}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
              />
            )}
          </>
        )}
      </motion.div>

      <motion.div
        ref={cardRef}
        className="absolute"
        initial={{ opacity: 0, top: cardTop + 12, left: cardLeft }}
        animate={{ opacity: 1, top: cardTop, left: cardLeft }}
        transition={spring}
        style={{ width: cardWidth }}
      >
        <div ref={panelRef} tabIndex={-1} className="relative rounded-[18px] outline-none border border-[var(--cj-border)] bg-[var(--cj-surface)] text-foreground shadow-[0_24px_48px_-20px_rgb(0_0_0/0.45)]">
          {arrow && (
            <span
              aria-hidden
              className={cn(
                "absolute h-3.5 w-3.5 rotate-45 border-[var(--cj-border)] bg-[var(--cj-surface)]",
                arrow === "top" ? "-top-[7px] border-l border-t" : "-bottom-[7px] border-b border-r"
              )}
              style={{ left: arrowX - 7 }}
            />
          )}
          <button
            type="button"
            onClick={close}
            aria-label="End the tour"
            className="absolute right-2.5 top-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--cj-surface-2)] hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={index}
              initial={reduceMotion ? false : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="p-5"
            >
              {step ? (
                <>
                  <div className="flex items-center gap-3 pr-8">
                    <span data-tint={step.tint} className="cj-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border" aria-hidden>
                      <step.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">
                        {index} of {STEPS.length}
                      </p>
                      <h2 id="tour-title" className="cj-h3 !text-[1.0625rem]">
                        {step.title}
                      </h2>
                    </div>
                  </div>
                  <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted-foreground">
                    {step.id === "account" && signedOut ? "Sign up free to save jobs, track applications and get alerts." : step.text}
                    {inMenu && " You will find it in the menu."}
                  </p>
                </>
              ) : index === 0 ? (
                <>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--cj-surface-2)]" aria-hidden>
                    <LogoMark className="h-6 w-6" />
                  </span>
                  <h2 id="tour-title" className="cj-h2 mt-3 !text-[1.375rem]">
                    Take a quick tour
                  </h2>
                  <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted-foreground">See where everything is on ChayanJobs. It takes about 30 seconds.</p>
                </>
              ) : (
                <>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ap-good-soft)] text-[var(--ap-good)]" aria-hidden>
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <motion.path d="M5 12.5l4.5 4.5L19 7" initial={{ pathLength: reduceMotion ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.1 }} />
                    </svg>
                  </span>
                  <h2 id="tour-title" className="cj-h2 mt-3 !text-[1.375rem]">
                    You are all set
                  </h2>
                  <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted-foreground">
                    {signedOut ? "Create a free account to save jobs and get alerts. " : ""}Open this tour again from Take a quick tour at the bottom of any page.
                  </p>
                </>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center gap-2 px-5 pb-5">
            {step && (
              <div className="mr-auto h-1 w-16 overflow-hidden rounded-full bg-[var(--cj-surface-2)]" aria-hidden>
                <motion.div className="h-full rounded-full bg-foreground" initial={false} animate={{ width: `${(index / STEPS.length) * 100}%` }} transition={spring} />
              </div>
            )}
            {index === 0 && (
              <button type="button" onClick={close} className="cj-btn mr-auto h-10 px-2 text-muted-foreground hover:text-foreground">
                Not now
              </button>
            )}
            {step && (
              <button type="button" onClick={() => setIndex(index - 1)} aria-label="Previous step" className="cj-btn cj-btn-outline h-10 w-10 px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden />
              </button>
            )}
            {index === FINISH ? (
              <div className="flex w-full gap-2">
                {signedOut && (
                  <Link href="/register" onClick={close} className="cj-btn cj-btn-outline h-10 flex-1 px-4">
                    Create account
                  </Link>
                )}
                <button type="button" onClick={close} className="cj-btn cj-btn-primary h-10 flex-1 px-5">
                  Done
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setIndex(index + 1)} className="cj-btn cj-btn-primary h-10 px-5">
                {index === 0 ? "Start tour" : index === STEPS.length ? "Finish" : "Next"}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
          <p className="sr-only" aria-live="polite">
            {step ? `Step ${index} of ${STEPS.length}: ${step.title}` : ""}
          </p>
        </div>
      </motion.div>
    </div>
  )
}
