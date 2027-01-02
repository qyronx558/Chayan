"use client"

import * as React from "react"
import Link from "next/link"
import { blogUrl, QUICKX, quickxLinkProps } from "@/lib/quickx/brand"
import { usePathname } from "next/navigation"
import { useSession, signOut } from "next-auth/react"
import {
 Home,
 Landmark,
 Building2,
 Award,
 IdCard,
 KeyRound,
 BookOpen,
 GraduationCap,
 Bell,
 CalendarDays,
 Newspaper,
 LogOut,
 ArrowUpRight,
 Menu,
 Wrench,
 Scale,
 LifeBuoy,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet"
import { TOOL_ICONS, TOOL_TINTS } from "@/components/tools/tool-icons"
import { DOWRY_PAGE, TOOL_PAGES } from "@/lib/tools/catalog"
import { POPULAR_COUNTRIES } from "@/lib/private-jobs/popular-countries"
import { cn } from "@/lib/utils"
import { isAdmin } from "@/lib/roles"
import { MenuAnchor } from "./MenuAnchor"
import { ThemeToggle } from "./ThemeToggle"
import { LogoSmall } from "@/components/layout/LogoSmall"
import { ACCOUNT_LINKS, ADMIN_LINK, AccountSummary } from "./AccountMenu"

const SECTIONS: { title: string; links: { title: string; href: string; icon: React.ElementType }[] }[] = [
 {
  title: "Browse",
  links: [
   { title: "Home", href: "/", icon: Home },
   { title: "Government jobs", href: "/jobs", icon: Landmark },
   { title: "Private jobs", href: "/private-jobs", icon: Building2 },
   { title: "Results", href: "/results", icon: Award },
   { title: "Admit cards", href: "/admit-cards", icon: IdCard },
   { title: "Answer keys", href: "/answer-keys", icon: KeyRound },
  ],
 },
 {
  title: "More",
  links: [
   { title: "Syllabus", href: "/syllabus", icon: BookOpen },
   { title: "Admissions", href: "/admissions", icon: GraduationCap },
   { title: "Exam calendar", href: "/exam-calendar", icon: CalendarDays },
   { title: "Notifications", href: "/notifications", icon: Bell },
   { title: QUICKX.menuLabel, href: blogUrl(), icon: Newspaper },
   { title: "Help centre", href: "/docs", icon: LifeBuoy },
  ],
 },
]

const ROW = "flex h-11 items-center gap-3 rounded-[12px] px-3 text-[0.9375rem] font-medium transition-colors"

function SectionTitle({ children }: { children: React.ReactNode }) {
 return <p className="px-3 pb-1 pt-4 text-[0.75rem] font-semibold text-muted-foreground">{children}</p>
}

export function MobileNav() {
 const pathname = usePathname()
 const { data: session } = useSession()
 const [open, setOpen] = React.useState(false)
 const user = session?.user

 const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))

 return (
  <Sheet open={open} onOpenChange={setOpen}>
   <SheetTrigger asChild>
    <Button variant="ghost" size="icon" className="shrink-0 rounded-full @min-[74rem]/header:hidden">
     <Menu className="h-5 w-5" />
     <span className="sr-only">Open menu</span>
    </Button>
   </SheetTrigger>
   <SheetContent side="left" className="w-[min(320px,88vw)] p-0 font-[family-name:var(--font-outlier)]">
    <SheetTitle className="sr-only">Menu</SheetTitle>
    <div className="flex h-full flex-col">
     <div className="flex h-16 items-center border-b border-rule/60 pl-4 pr-14">
      <SheetClose asChild>
       <LogoSmall />
      </SheetClose>
     </div>

     <div className="flex-1 overflow-y-auto px-2 pb-4">
      {user && (
       <div className="mx-1 mt-3 rounded-[16px] border border-rule/60 bg-paper-2/60 p-3">
        <AccountSummary user={user} />
        <ul className="mt-3 space-y-0.5">
         {isAdmin(user.role) && (
          <li>
           <SheetClose asChild>
            <Link href={ADMIN_LINK.href} target="_blank" rel="noopener noreferrer" className={cn(ROW, "text-foreground hover:bg-paper-3")}>
             <ADMIN_LINK.icon className="h-4 w-4 text-muted-foreground" aria-hidden />
             {ADMIN_LINK.label}
             <ArrowUpRight className="ml-auto h-4 w-4 text-muted-foreground" aria-label="opens in a new tab" />
            </Link>
           </SheetClose>
          </li>
         )}
         {ACCOUNT_LINKS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
           <SheetClose asChild>
            <Link href={href} className={cn(ROW, "text-foreground hover:bg-paper-3")}>
             <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
             {label}
            </Link>
           </SheetClose>
          </li>
         ))}
        </ul>
       </div>
      )}

      <nav aria-label="Mobile">
       {SECTIONS.map((section) => (
        <div key={section.title}>
         <SectionTitle>{section.title}</SectionTitle>
         <ul className="space-y-0.5">
          {section.links.map(({ title, href, icon: Icon }) => {
           const active = isActive(href)
           return (
            <li key={href}>
             <SheetClose asChild>
              <Link
               href={href}
               {...quickxLinkProps(href)}
               aria-current={active ? "page" : undefined}
               className={cn(
                ROW,
                active ? "bg-paper-2 text-foreground" : "text-muted-foreground hover:bg-paper-2 hover:text-foreground"
               )}
              >
               <Icon className="h-4 w-4" aria-hidden />
               {title}
              </Link>
             </SheetClose>
            </li>
           )
          })}
         </ul>
        </div>
       ))}
       <SectionTitle>Private jobs in other countries</SectionTitle>
       <ul className="grid grid-cols-2 gap-x-2">
        {POPULAR_COUNTRIES.map(({ code, label, href }) => (
         <li key={code}>
          <SheetClose asChild>
           <MenuAnchor prefetch={false} href={href} className="nav-link flex min-h-11 items-center px-3 text-[0.875rem] font-medium leading-snug text-foreground">
            {label}
           </MenuAnchor>
          </SheetClose>
         </li>
        ))}
       </ul>
       <SectionTitle>Free tools</SectionTitle>
       <ul className="grid grid-cols-2 gap-2 px-1">
        {TOOL_PAGES.map(({ slug, name }) => {
         const Icon = TOOL_ICONS[slug]
         const href = `/tools/${slug}`
         return (
          <li key={slug} data-tint={TOOL_TINTS[slug]}>
           <SheetClose asChild>
            <Link href={href} aria-current={isActive(href) ? "page" : undefined} className="nav-link flex min-h-12 items-center gap-2 border border-rule/60 px-2 text-[0.875rem] font-medium text-foreground">
             <span className="nav-icon flex h-8 w-8 shrink-0 items-center justify-center">
              <Icon className="h-4 w-4" aria-hidden />
             </span>
             {name}
            </Link>
           </SheetClose>
          </li>
         )
        })}
       </ul>
       <SheetClose asChild>
        <Link href="/tools" className={cn(ROW, "mt-1 text-foreground hover:bg-paper-2")}>
         <Wrench className="h-4 w-4 text-muted-foreground" aria-hidden />
         All free tools
        </Link>
       </SheetClose>
       <SheetClose asChild>
        <Link href={`/tools/${DOWRY_PAGE.slug}`} className={cn(ROW, "text-foreground hover:bg-paper-2")}>
         <Scale className="h-4 w-4 text-muted-foreground" aria-hidden />
         Dowry calculator
        </Link>
       </SheetClose>
      </nav>
     </div>

     <div className="space-y-3 border-t border-rule/60 p-4">
      <div className="flex items-center justify-between">
       <span className="text-[0.875rem] font-medium text-muted-foreground">Theme</span>
       <ThemeToggle />
      </div>
      {user ? (
       <button
        type="button"
        onClick={() => {
         setOpen(false)
         signOut()
        }}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-rule-2/60 text-[0.875rem] font-semibold text-foreground transition-colors hover:border-foreground"
       >
        <LogOut className="h-4 w-4" aria-hidden />
        Sign out
       </button>
      ) : (
       <div className="grid grid-cols-2 gap-2">
        <SheetClose asChild>
         <Link
          href="/login"
          className="flex h-11 items-center justify-center rounded-full border border-rule-2/60 text-[0.875rem] font-semibold text-foreground transition-colors hover:border-foreground"
         >
          Log in
         </Link>
        </SheetClose>
        <SheetClose asChild>
         <Link
          href="/register"
          className="flex h-11 items-center justify-center rounded-full bg-brick text-[0.875rem] font-semibold text-brick-ink transition-colors hover:bg-brick/90"
         >
          Register
         </Link>
        </SheetClose>
       </div>
      )}
     </div>
    </div>
   </SheetContent>
  </Sheet>
 )
}
