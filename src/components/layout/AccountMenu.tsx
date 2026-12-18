"use client"

import Link from "next/link"
import { signOut } from "next-auth/react"
import type { Session } from "next-auth"
import { ArrowUpRight, Bookmark, ChevronDown, ClipboardList, LayoutDashboard, LogOut, User } from "lucide-react"
import { cn } from "@/lib/utils"
import { isAdmin } from "@/lib/roles"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
 DropdownMenu,
 DropdownMenuContent,
 DropdownMenuGroup,
 DropdownMenuItem,
 DropdownMenuSeparator,
 DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type SessionUser = NonNullable<Session["user"]>

export const ACCOUNT_LINKS = [
 { href: "/profile", label: "My profile", icon: User },
 { href: "/applications", label: "My applications", icon: ClipboardList },
 { href: "/bookmarks", label: "Saved jobs", icon: Bookmark },
] as const

export const ADMIN_LINK = { href: "/admin/dashboard", label: "Admin dashboard", icon: LayoutDashboard } as const

function initials(name?: string | null, email?: string | null) {
 const source = (name || email || "U").trim()
 const parts = source.split(/\s+/).filter(Boolean)
 return ((parts[0]?.[0] ?? "U") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

export function UserAvatar({ user, className }: { user: SessionUser; className?: string }) {
 return (
  <Avatar className={cn("h-9 w-9 rounded-full", className)}>
   <AvatarImage src={user.image ?? undefined} alt="" className="rounded-full object-cover" />
   <AvatarFallback className="rounded-full bg-foreground text-[0.8125rem] font-semibold text-background">
    {initials(user.name, user.email)}
   </AvatarFallback>
  </Avatar>
 )
}

/** Avatar, name, email and role: the top of the account menu on desktop and mobile. */
export function AccountSummary({ user, className }: { user: SessionUser; className?: string }) {
 const admin = isAdmin(user.role)
 return (
  <div className={cn("flex min-w-0 items-center gap-3", className)}>
   <UserAvatar user={user} className="h-10 w-10" />
   <div className="min-w-0 flex-1">
    <div className="flex min-w-0 items-center gap-2">
     <p className="truncate text-[0.875rem] font-semibold text-foreground">{user.name || "Your account"}</p>
     {admin && (
      <span className="shrink-0 rounded-full border border-rule/70 bg-paper-2 px-2 py-px text-[0.6875rem] font-semibold text-foreground">
       Admin
      </span>
     )}
    </div>
    {user.email && <p className="truncate text-[0.8125rem] text-muted-foreground">{user.email}</p>}
   </div>
  </div>
 )
}

const ITEM =
 "flex h-10 cursor-pointer items-center gap-3 rounded-[10px] px-2.5 text-[0.875rem] font-medium text-foreground focus:bg-paper-2 data-[highlighted]:bg-paper-2"

/** Desktop account menu: avatar trigger and a grouped dropdown. */
export function AccountMenu({ user }: { user: SessionUser }) {
 const admin = isAdmin(user.role)

 return (
  <DropdownMenu modal={false}>
   <DropdownMenuTrigger asChild>
    <button
     type="button"
     aria-label="Open account menu"
     className="ml-1 flex h-10 items-center gap-1 rounded-full border border-rule/70 p-0.5 pr-2 transition-colors hover:border-rule-2 data-[state=open]:border-rule-2 data-[state=open]:bg-paper-2"
    >
     <UserAvatar user={user} className="h-8 w-8" />
     <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden />
    </button>
   </DropdownMenuTrigger>
   <DropdownMenuContent
    align="end"
    sideOffset={8}
    className="w-72 rounded-[16px] border-rule/70 p-1.5 font-[family-name:var(--font-outlier)] shadow-[0_1px_2px_rgb(30_25_20/.06),0_20px_40px_-16px_rgb(30_25_20/.3)] dark:shadow-[0_20px_40px_-16px_rgb(0_0_0/.7)]"
   >
    <AccountSummary user={user} className="px-2.5 py-2.5" />
    <DropdownMenuSeparator className="mx-0 my-1.5 bg-rule/50" />

    {admin && (
     <>
      <DropdownMenuGroup>
       <DropdownMenuItem asChild className={ITEM}>
        <Link href={ADMIN_LINK.href} target="_blank" rel="noopener noreferrer">
         <ADMIN_LINK.icon className="h-4 w-4 text-muted-foreground" aria-hidden />
         {ADMIN_LINK.label}
         <ArrowUpRight className="ml-auto h-4 w-4 text-muted-foreground" aria-label="opens in a new tab" />
        </Link>
       </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator className="mx-0 my-1.5 bg-rule/50" />
     </>
    )}

    <DropdownMenuGroup>
     {ACCOUNT_LINKS.map(({ href, label, icon: Icon }) => (
      <DropdownMenuItem key={href} asChild className={ITEM}>
       <Link href={href}>
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
        {label}
       </Link>
      </DropdownMenuItem>
     ))}
    </DropdownMenuGroup>

    <DropdownMenuSeparator className="mx-0 my-1.5 bg-rule/50" />
    <DropdownMenuItem onSelect={() => signOut()} className={ITEM}>
     <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden />
     Sign out
    </DropdownMenuItem>
   </DropdownMenuContent>
  </DropdownMenu>
 )
}
