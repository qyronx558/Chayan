"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import {
 ChevronDown,
 Briefcase,
 Building2,
 BookOpen,
 GraduationCap,
 Bell,
 Newspaper,
 CalendarDays,
 Wrench,
 LifeBuoy,
 Landmark,
 MapPin,
 ClipboardCheck,
 ImageIcon,
 IndianRupee,
 ArrowUpRight,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { AccountMenu } from "./AccountMenu"
import { TOUR_MENU_EVENT } from "@/components/onboarding/tour-events"
import { ThemeToggle } from "./ThemeToggle"
import { MobileNav } from "./MobileNav"
import { SearchDialog, useSearchDialog } from "@/components/layout/SearchDialog"
import { SearchTrigger } from "@/components/search/SearchTrigger"
import { LogoSmall } from "@/components/layout/LogoSmall"
import { NotificationBell } from "./NotificationBell"

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
 const pathname = usePathname()
 const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href)
 return (
  <Link
   href={href}
   aria-current={isActive ? "page" : undefined}
   className={cn(
    "inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-[0.875rem] font-medium transition-colors",
    isActive ? "bg-paper-2 text-foreground" : "text-muted-foreground hover:bg-paper-2 hover:text-foreground"
   )}
  >
   {children}
  </Link>
 )
}

interface MenuItem {
 href: string
 icon: React.ElementType
 label: string
 description: string
 newTab?: boolean
 /** Lets the product tour point at this item. */
 tour?: string
}

/* Opens on hover for mouse users and on click or Enter for everyone else.
 * Escape and focus leaving the menu close it. */
function NavDropdown({ label, isActive, items }: { label: string; isActive: boolean; items: MenuItem[] }) {
 const [open, setOpen] = React.useState(false)
 const id = React.useId()

 // The product tour opens a menu to point at something inside it.
 React.useEffect(() => {
  const onTour = (e: Event) => setOpen((e as CustomEvent<string | null>).detail === label)
  window.addEventListener(TOUR_MENU_EVENT, onTour)
  return () => window.removeEventListener(TOUR_MENU_EVENT, onTour)
 }, [label])

 return (
  <div
   className="relative"
   onMouseEnter={() => setOpen(true)}
   onMouseLeave={() => setOpen(false)}
   onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
   onBlur={(e) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false)
   }}
  >
   <button
    type="button"
    aria-expanded={open}
    aria-controls={id}
    onClick={() => setOpen((o) => !o)}
    className={cn(
     "inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-[0.875rem] font-medium transition-colors",
     isActive || open ? "bg-paper-2 text-foreground" : "text-muted-foreground hover:bg-paper-2 hover:text-foreground"
    )}
   >
    {label}
    <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} aria-hidden />
   </button>
   {open && (
    <div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2">
     <ul
      id={id}
      onClick={() => setOpen(false)}
      className="w-80 rounded-[16px] border border-rule/70 bg-background p-2 shadow-[0_1px_2px_rgb(30_25_20/.06),0_20px_40px_-16px_rgb(30_25_20/.28)] animate-in fade-in slide-in-from-top-1 duration-150 dark:shadow-[0_20px_40px_-16px_rgb(0_0_0/.7)]"
     >
      {items.map((item) => (
       <li key={item.href}>
        <DropdownItem {...item} />
       </li>
      ))}
     </ul>
    </div>
   )}
  </div>
 )
}

function DropdownItem({ href, icon: Icon, label, description, newTab, tour }: MenuItem) {
 return (
  <Link
   href={href}
   data-tour={tour}
   {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
   className="flex items-start gap-3 rounded-[12px] p-2.5 transition-colors hover:bg-paper-2"
  >
   <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule/60 bg-paper-2 text-foreground">
    <Icon className="h-4 w-4" aria-hidden />
   </span>
   <span className="min-w-0">
    <span className="flex items-center gap-1 text-[0.875rem] font-semibold text-foreground">
     {label}
     {newTab && <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="opens in a new tab" />}
    </span>
    <span className="block text-[0.8125rem] leading-snug text-muted-foreground">{description}</span>
   </span>
  </Link>
 )
}

const JOB_ITEMS: MenuItem[] = [
 { href: "/jobs", icon: Landmark, label: "Government jobs", description: "Central and state vacancies", tour: "gov-jobs" },
 { href: "/private-jobs", icon: Building2, label: "Private jobs", description: "Verified companies hiring now", tour: "private-jobs" },
 { href: "/jobs/states", icon: MapPin, label: "Jobs by state", description: "Openings near you" },
 { href: "/employer", icon: Briefcase, label: "For employers", description: "Post a job for free", newTab: true },
]

const TOOL_ITEMS: MenuItem[] = [
 { href: "/tools/eligibility-checker", icon: ClipboardCheck, label: "Eligibility checker", description: "Jobs you can apply for" },
 { href: "/tools/age-calculator", icon: CalendarDays, label: "Age calculator", description: "Age on the cut-off date" },
 { href: "/tools/photo-resizer", icon: ImageIcon, label: "Photo resizer", description: "Photo and signature for forms" },
 { href: "/tools/salary-calculator", icon: IndianRupee, label: "Salary explorer", description: "In-hand pay by pay level" },
 { href: "/tools", icon: Wrench, label: "All free tools", description: "Everything in one place" },
]

const MORE_ITEMS: MenuItem[] = [
 { href: "/syllabus", icon: BookOpen, label: "Syllabus", description: "Exam pattern and topics" },
 { href: "/admissions", icon: GraduationCap, label: "Admissions", description: "College and course forms" },
 { href: "/exam-calendar", icon: CalendarDays, label: "Exam calendar", description: "Every important date", tour: "calendar" },
 { href: "/notifications", icon: Bell, label: "Notifications", description: "Latest official notices" },
 { href: "/blog", icon: Newspaper, label: "Guides", description: "Tips for forms and exams" },
 { href: "/docs", icon: LifeBuoy, label: "Help centre", description: "Answers to common questions" },
]

export function Header() {
 const pathname = usePathname()
 const { data: session } = useSession()
 const { open: searchOpen, setOpen: setSearchOpen } = useSearchDialog()
 const [scrolled, setScrolled] = React.useState(false)

 React.useEffect(() => {
  const handleScroll = () => setScrolled(window.scrollY > 10)
  window.addEventListener("scroll", handleScroll, { passive: true })
  return () => window.removeEventListener("scroll", handleScroll)
 }, [])

 const jobsActive = pathname.startsWith("/jobs") || pathname.startsWith("/private-jobs")
 const toolsActive = pathname.startsWith("/tools")
 const moreActive = pathname.startsWith("/syllabus") || pathname.startsWith("/admissions") || pathname.startsWith("/notifications") || pathname.startsWith("/blog") || pathname.startsWith("/exam-calendar") || pathname.startsWith("/careers") || pathname.startsWith("/docs")

 return (
  <>
   <header
    className={cn(
     "sticky top-[env(safe-area-inset-top)] z-50 w-full max-w-[100vw] border-b border-rule/60 bg-background font-[family-name:var(--font-outlier)] transition-shadow duration-200",
     scrolled && "shadow-[0_8px_24px_-18px_rgb(30_25_20/.35)]"
    )}
   >
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
     <div className="flex h-16 items-center justify-between gap-2 xl:gap-3 min-w-0">
      <div className="flex min-w-0 shrink-0 items-center gap-1 xl:mr-4">
       <span data-tour="menu" className="contents">
        <MobileNav />
       </span>
       <LogoSmall />
      </div>

      <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 xl:flex" aria-label="Main">
       <NavDropdown label="Jobs" isActive={jobsActive} items={JOB_ITEMS} />
       <span data-tour="updates" className="contents">
        <NavLink href="/results">Results</NavLink>
        <NavLink href="/admit-cards">Admit cards</NavLink>
        <NavLink href="/answer-keys">Answer keys</NavLink>
       </span>
       <NavDropdown label="Tools" isActive={toolsActive} items={TOOL_ITEMS} />
       <NavDropdown label="More" isActive={moreActive} items={MORE_ITEMS} />
      </nav>

      <div className="flex shrink-0 items-center gap-1">
       <span data-tour="search" className="contents">
        <SearchTrigger
         onTrigger={() => setSearchOpen(true)}
         placeholder="Search jobs, results..."
         className="mr-1 hidden w-56 shrink-0 lg:flex xl:w-44 2xl:w-64"
        />
       </span>

       <span data-tour="bell" className="contents">
        <NotificationBell />
       </span>

       {/* Phones: the theme switch lives in the side menu, so the account button has room */}
       <div className="hidden sm:contents">
        <ThemeToggle />
       </div>

       <span data-tour="account" className="contents">
       {session?.user ? (
        <AccountMenu user={session.user} />
       ) : (
        <>
        <Link
         href="/login"
         className="ml-1 inline-flex h-10 items-center rounded-full border border-rule-2/60 px-4 text-[0.875rem] font-semibold text-foreground transition-colors hover:border-foreground"
        >
         Log in
        </Link>
        <Link
         href="/register"
         className="ml-1 hidden h-10 items-center rounded-full bg-brick px-4 text-[0.875rem] font-semibold text-brick-ink transition-colors hover:bg-brick/90 sm:inline-flex"
        >
         Register
        </Link>
        </>
       )}
       </span>
      </div>
     </div>
     <div className="pb-3 lg:hidden min-w-0" data-tour="search">
      <SearchTrigger
       onTrigger={() => setSearchOpen(true)}
       placeholder="Search jobs, results, admit cards..."
       className="w-full min-w-0"
      />
     </div>
    </div>
   </header>

   <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
  </>
 )
}
