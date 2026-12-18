"use client"

import { Suspense, useEffect, useRef, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import { Bell, Bookmark, FileText, Home, LogOut, Settings, ShieldCheck, SlidersHorizontal, User, type LucideIcon } from "lucide-react"
import { isAdmin } from "@/lib/roles"
import { ADMIN_LINK, UserAvatar } from "@/components/layout/AccountMenu"
import { JOB_SIDES } from "@/components/account/sides"
import { profileTab, tabHref, type ProfileTab } from "@/components/account/tabs"

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  tab?: ProfileTab
  tint?: string
}

const tabItem = (tab: ProfileTab, label: string, icon: LucideIcon): NavItem => ({ href: tabHref(tab), label, icon, tab })
const { government, private: company } = JOB_SIDES

const GROUPS: { title?: string; items: NavItem[] }[] = [
  { items: [tabItem("overview", "Overview", Home)] },
  {
    title: "My jobs",
    items: [
      { href: government.applications, label: "Government", icon: government.icon, tint: government.tint },
      { href: company.applications, label: "Private", icon: company.icon, tint: company.tint },
      { href: "/bookmarks", label: "Saved", icon: Bookmark },
    ],
  },
  {
    title: "Profile",
    items: [tabItem("profile", "Personal details", User), tabItem("preferences", "Job preferences", SlidersHorizontal), tabItem("resume", "Resume", FileText)],
  },
  {
    title: "Account",
    items: [tabItem("security", "Security", ShieldCheck), tabItem("notifications", "Notifications", Bell), tabItem("settings", "Settings", Settings)],
  },
]

const ROW = "flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-[var(--cj-surface-2)] hover:text-foreground aria-[current=page]:bg-[var(--cj-surface-2)] aria-[current=page]:font-semibold aria-[current=page]:text-foreground"

function NavIcon({ item }: { item: NavItem }) {
  if (!item.tint) return <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
  return (
    <span data-tint={item.tint} className="shrink-0" aria-hidden>
      <item.icon className="h-[18px] w-[18px] text-[var(--tint)]" />
    </span>
  )
}

function AccountNav() {
  const pathname = usePathname()
  const tab = profileTab(useSearchParams().get("tab"))
  const { data: session } = useSession()
  const admin = isAdmin(session?.user?.role)
  const chips = useRef<HTMLDivElement>(null)

  const isCurrent = (item: NavItem) => (item.tab ? pathname === "/profile" && item.tab === tab : pathname === item.href)
  // Admin accounts manage content, so they have no job preferences to fill in.
  const groups = GROUPS.map((g) => ({ ...g, items: admin ? g.items.filter((i) => i.tab !== "preferences") : g.items }))

  // Phones: bring the open section into view in the sideways list.
  useEffect(() => {
    const box = chips.current
    const active = box?.querySelector<HTMLElement>("[aria-current=page]")
    if (box && active) box.scrollTo({ left: active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2 })
  }, [pathname, tab])

  return (
    <>
      <nav aria-label="Account" className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
        {session?.user && (
          <div className="mb-5 flex items-center gap-3 px-3">
            <UserAvatar user={session.user} className="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{session.user.name || "Your account"}</p>
              <p className="truncate text-[0.8125rem] text-muted-foreground">{session.user.email}</p>
            </div>
          </div>
        )}
        {groups.map((group, i) => (
          <div key={group.title ?? i} className="mb-4">
            {group.title && <p className="px-3 pb-1 text-[0.8125rem] text-muted-foreground">{group.title}</p>}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} aria-current={isCurrent(item) ? "page" : undefined} className={ROW}>
                    <NavIcon item={item} />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="border-t pt-3">
          {admin && (
            <Link href={ADMIN_LINK.href} className={ROW}>
              <ADMIN_LINK.icon className="h-[18px] w-[18px]" aria-hidden />
              {ADMIN_LINK.label}
            </Link>
          )}
          <button type="button" onClick={() => signOut()} className={ROW}>
            <LogOut className="h-[18px] w-[18px]" aria-hidden />
            Sign out
          </button>
        </div>
      </nav>

      <nav aria-label="Account" className="sticky top-28 z-30 -mx-4 min-w-0 border-b bg-background sm:-mx-6 lg:hidden">
        <div ref={chips} className="cj-scroll flex gap-2 overflow-x-auto px-4 py-2.5 sm:px-6">
          {groups.flatMap((g) => g.items).map((item) => (
            <Link key={item.href} href={item.href} aria-current={isCurrent(item) ? "page" : undefined} data-active={isCurrent(item)} className="cj-chip !h-11 shrink-0 !px-4 !text-sm">
              {item.tint && <span data-tint={item.tint} className="cj-dot" aria-hidden />}
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  )
}

/** Frame of every signed-in page: profile, applications and saved items share one menu. */
export function AccountShell({ children }: { children: ReactNode }) {
  const { status } = useSession()

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container !max-w-6xl pb-28 pt-0 sm:pb-24 lg:pt-10">
        {status === "unauthenticated" ? (
          <div className="mx-auto max-w-3xl pt-6 lg:pt-0">{children}</div>
        ) : (
          <div className="grid gap-x-10 lg:grid-cols-[14.5rem_minmax(0,1fr)]">
            <Suspense fallback={<div className="cj-skel h-16 lg:h-96" aria-hidden />}>
              <AccountNav />
            </Suspense>
            <div className="min-w-0 pt-6 lg:pt-0">{children}</div>
          </div>
        )}
      </div>
    </div>
  )
}
