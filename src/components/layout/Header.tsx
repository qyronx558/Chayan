"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { cn } from "@/lib/utils"
import { AccountMenu } from "./AccountMenu"
import { MegaMenu, MegaMenuGroup } from "./MegaMenu"
import { navItemClass } from "./nav-item"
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
   className={navItemClass({ isCurrent: isActive })}
  >
   {children}
  </Link>
 )
}

/**
 * The bar adapts to its own width measured in the visitor's text size, not to the
 * screen, so larger browser text or zoom switches to the menu button instead of
 * making things overlap. The search box is the only part that gives up space.
 */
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
     <div className="@container/header">
     <div className="flex h-16 min-w-0 items-center justify-between gap-2 @min-[74rem]/header:gap-3">
      <div className="flex min-w-0 items-center gap-1 lg:shrink-0">
       <span data-tour="menu" className="contents">
        <MobileNav />
       </span>
       <LogoSmall />
      </div>

      <nav className="hidden shrink-0 items-center gap-0.5 @min-[74rem]/header:flex" aria-label="Main">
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

      <div className="flex shrink-0 items-center gap-1 lg:min-w-0 lg:shrink">
       <span data-tour="search" className="contents">
        <SearchTrigger
         onTrigger={() => setSearchOpen(true)}
         placeholder="Search"
         className="mr-1 hidden w-64 min-w-10 shrink overflow-hidden px-3 lg:flex"
        />
       </span>

       <div className="flex shrink-0 items-center gap-1">
       {/* Tiny screens with huge text: Notifications is also in the menu */}
       <span data-tour="bell" className="contents @max-[14rem]/header:hidden">
        <NotificationBell />
       </span>

       {/* Phones: the theme switch lives in the side menu, so the account button has room */}
       <div className="hidden @min-[36rem]/header:contents">
        <ThemeToggle />
       </div>

       <span data-tour="account" className="contents">
       {session?.user ? (
        <AccountMenu user={session.user} />
       ) : (
        <>
        <Link
         href="/login"
         className="ml-1 @max-[24rem]/header:ml-0 inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 ring-2 ring-inset ring-foreground @max-[24rem]/header:px-3 text-[0.9375rem] @max-[24rem]/header:text-[0.875rem] font-bold text-foreground transition-colors hover:bg-foreground hover:text-background"
        >
         Log in
        </Link>
        <Link
         href="/register"
         className="ml-1 hidden h-10 items-center whitespace-nowrap rounded-full bg-brick px-5 text-[0.9375rem] font-bold text-brick-ink shadow-[0_6px_16px_-6px_var(--color-brick)] transition-[box-shadow,filter] hover:shadow-[0_8px_20px_-4px_var(--color-brick)] hover:brightness-110 @min-[36rem]/header:inline-flex"
        >
         Register
        </Link>
        </>
       )}
       </span>
       </div>
      </div>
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
