"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { cn } from "@/lib/utils"
import { AccountMenu } from "./AccountMenu"
import { MegaMenu, MegaMenuGroup } from "./MegaMenu"
import { NAV_MENUS } from "./nav-menus"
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

export function Header() {
 const { data: session } = useSession()
 const { open: searchOpen, setOpen: setSearchOpen } = useSearchDialog()
 const [scrolled, setScrolled] = React.useState(false)

 React.useEffect(() => {
  const handleScroll = () => setScrolled(window.scrollY > 10)
  window.addEventListener("scroll", handleScroll, { passive: true })
  return () => window.removeEventListener("scroll", handleScroll)
 }, [])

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
       <MegaMenuGroup>
       <MegaMenu menu={NAV_MENUS.jobs} />
       <span data-tour="updates" className="contents">
        <NavLink href="/results">Results</NavLink>
        <NavLink href="/admit-cards">Admit cards</NavLink>
        <NavLink href="/answer-keys">Answer keys</NavLink>
       </span>
       <MegaMenu menu={NAV_MENUS.tools} />
       <MegaMenu menu={NAV_MENUS.more} />
       </MegaMenuGroup>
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
