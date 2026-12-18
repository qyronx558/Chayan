"use client"
import { useState, useEffect, useCallback } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { Eye, Send, UserCheck, CalendarClock, Trophy, Briefcase, XCircle, MinusCircle, Check, ChevronDown, ListChecks, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { unmarkApplied, useAppliedAt } from "@/lib/private-jobs/applied-store"

export type PrivateStatus = "saved" | "applied" | "shortlisted" | "interview" | "offer" | "joined" | "rejected" | "withdrawn"

export const PRIVATE_STATUSES: { value: PrivateStatus; label: string; icon: typeof Eye; color: string; active: string }[] = [
 { value: "saved", label: "Saved", icon: Eye, color: "text-brick", active: "bg-paper-3" },
 { value: "applied", label: "Applied", icon: Send, color: "text-brick", active: "bg-paper-3" },
 { value: "shortlisted", label: "Shortlisted", icon: UserCheck, color: "text-brick", active: "bg-paper-3" },
 { value: "interview", label: "Interview", icon: CalendarClock, color: "text-brick", active: "bg-paper-2" },
 { value: "offer", label: "Offer", icon: Trophy, color: "text-foreground", active: "bg-paper-3" },
 { value: "joined", label: "Joined", icon: Briefcase, color: "text-foreground", active: "bg-paper-3" },
 { value: "rejected", label: "Rejected", icon: XCircle, color: "text-brick", active: "bg-paper-2" },
 { value: "withdrawn", label: "Withdrawn", icon: MinusCircle, color: "text-muted-foreground", active: "bg-ink-2" },
]

export function PrivateTracker({ privateJobId, className = "", onChange }: { privateJobId: string; className?: string; onChange?: (s: PrivateStatus | null) => void }) {
 const { data: session } = useSession()
 const router = useRouter()
 const [tracked, setStatus] = useState<PrivateStatus | null>(null)
 const appliedAt = useAppliedAt(privateJobId)
 const [loading, setLoading] = useState(false)
 const [checking, setChecking] = useState(true)

 const refresh = useCallback(async () => {
  try {
   const res = await fetch("/api/private-applications")
   if (!res.ok) return
   const json = await res.json()
   const found = (json.data || []).find((x: { job: { id: string }; status: PrivateStatus }) => x.job.id === privateJobId)
   setStatus(found?.status || null)
  } catch { /* ignore */ } finally { setChecking(false) }
 }, [privateJobId])

 useEffect(() => {
  if (!session?.user) { setChecking(false); return }
  refresh()
  // Opening the application elsewhere (Apply room) moves this job to Applied.
  const onApplied = (e: Event) => { if ((e as CustomEvent<{ id: string }>).detail?.id === privateJobId) window.setTimeout(refresh, 800) }
  window.addEventListener("cj-applied-change", onApplied)
  return () => window.removeEventListener("cj-applied-change", onApplied)
 }, [session, refresh, privateJobId])

 const update = async (next: PrivateStatus) => {
  if (!session?.user) { router.push("/login"); return }
  setLoading(true)
  try {
   const res = await fetch("/api/private-applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ privateJobId, status: next }),
   })
   const json = await res.json()
   if (json.success) {
    setStatus(next)
    onChange?.(next)
    if (next === "saved") unmarkApplied(privateJobId, { server: false })
    toast(`Status set to ${next}`, "success")
   } else toast(json.error || "Status was not saved. Try again.", "destructive")
  } catch { toast("Status was not saved. Check your connection.", "destructive") } finally { setLoading(false) }
 }

 const stop = async () => {
  setLoading(true)
  try {
   await fetch(`/api/private-applications?privateJobId=${privateJobId}`, { method: "DELETE" })
   setStatus(null)
   onChange?.(null)
   unmarkApplied(privateJobId, { server: false })
  } finally { setLoading(false) }
 }

 // Applied from this device (guests too) before the account knows about it.
 const status = tracked ?? (appliedAt ? "applied" : null)
 if (checking) return <div aria-hidden className={cn("h-11 w-28 animate-pulse rounded-full bg-paper-2", className)} />
 const info = PRIVATE_STATUSES.find((s) => s.value === status)

 return (
  <DropdownMenu>
   <DropdownMenuTrigger asChild>
    <button
     type="button"
     disabled={loading}
     aria-label={info ? `Application status: ${info.label}. Change it` : "Track this application"}
     className={cn(
      "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-rule px-4 text-sm font-semibold text-foreground transition-colors hover:border-foreground disabled:opacity-60",
      info && "border-foreground",
      className
     )}
    >
     {info ? <info.icon className="h-4 w-4" aria-hidden /> : <ListChecks className="h-4 w-4" aria-hidden />}
     {info ? info.label : "Track"}
     <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden />
    </button>
   </DropdownMenuTrigger>
   <DropdownMenuContent
    align="end"
    sideOffset={8}
    className="w-56 rounded-[16px] border-rule/70 p-1.5 font-[family-name:var(--font-outlier)] shadow-[0_1px_2px_rgb(30_25_20/.06),0_20px_40px_-16px_rgb(30_25_20/.3)] dark:shadow-[0_20px_40px_-16px_rgb(0_0_0/.7)]"
   >
    <DropdownMenuLabel className="px-2.5 py-2 text-sm font-semibold text-foreground">Application status</DropdownMenuLabel>
    <DropdownMenuSeparator className="mx-0 my-1 bg-rule/50" />
    {PRIVATE_STATUSES.map((s) => (
     <DropdownMenuItem key={s.value} onClick={() => update(s.value)} className={cn("min-h-10 gap-2.5 rounded-[10px] px-2.5 text-sm focus:bg-paper-2", status === s.value && "font-semibold")}>
      <s.icon className="h-4 w-4 text-muted-foreground" aria-hidden /> {s.label}
      {status === s.value && <Check className="ml-auto h-4 w-4" aria-label="Current status" />}
     </DropdownMenuItem>
    ))}
    {status && (
     <>
      <DropdownMenuSeparator className="mx-0 my-1 bg-rule/50" />
      <DropdownMenuItem onClick={stop} className="min-h-10 gap-2.5 rounded-[10px] px-2.5 text-sm text-brick focus:bg-paper-2 focus:text-brick">
       <Trash2 className="h-4 w-4" aria-hidden /> Stop tracking
      </DropdownMenuItem>
     </>
    )}
   </DropdownMenuContent>
  </DropdownMenu>
 )
}
