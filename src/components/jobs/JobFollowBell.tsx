"use client"

import { useState, useEffect, useCallback } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { Bell, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { ApplicationTracker, type TrackerStatus } from "@/components/jobs/ApplicationTracker"

interface JobFollowBellProps {
 jobId: string
 className?: string
}

export function JobFollowBell({ jobId, className = "" }: JobFollowBellProps) {
 const { data: session } = useSession()
 const router = useRouter()
 const [tracked, setTracked] = useState(false)
 const [, setStatus] = useState<TrackerStatus | null>(null)
 const [loading, setLoading] = useState(false)
 const [checking, setChecking] = useState(true)

 const refresh = useCallback(async () => {
  try {
   const res = await fetch(`/api/applications/check?jobId=${jobId}`)
   const json = await res.json()
   setTracked(!!json.tracked)
   setStatus(json.application?.status || null)
  } catch {
  } finally {
   setChecking(false)
  }
 }, [jobId])

 useEffect(() => {
  if (!session?.user) {
   setChecking(false)
   return
  }
  refresh()
 }, [session, refresh])

 const subscribe = async () => {
  if (!session?.user) {
   router.push("/login")
   return
  }
  setLoading(true)
  try {
   const res = await fetch("/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jobId, type: "job", status: "interested" }),
   })
   if (res.ok) {
    setTracked(true)
    setStatus("interested")
   }
  } catch {
  } finally {
   setLoading(false)
  }
 }

 if (checking) {
  return <span aria-hidden className={cn("cj-skel inline-block h-11 w-36 !rounded-full", className)} />
 }

 if (!tracked) {
  return (
   <button
    type="button"
    disabled={loading}
    onClick={subscribe}
    className={cn("cj-btn cj-btn-outline disabled:opacity-60", className)}
    title="Get reminders for this job's admit card, exam and result updates"
   >
    {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}
    Follow updates
   </button>
  )
 }

 return <ApplicationTracker jobId={jobId} type="job" variant="pill" className={className} />
}
