"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { BarChart3 } from "lucide-react"

/**
 * Shown just below the tracker/bookmark row on private job detail -
 * only to users who can monitor this job (owner / company member / admin).
 */
export function EmployerMonitorButton({ privateJobId }: { privateJobId: string }) {
 const { data: session } = useSession()
 const [allowedId, setAllowedId] = useState<string | null>(null)

 useEffect(() => {
  if (!session?.user) return
  let cancelled = false
  fetch("/api/employer/jobs")
   .then((r) => r.json())
   .then((j) => {
    if (cancelled || !j.success) return
    const found = (j.data || []).find((x: { id: string }) => x.id === privateJobId)
    if (found) setAllowedId(found.id)
   })
   .catch(() => {})
  return () => { cancelled = true }
 }, [session, privateJobId])

 if (!allowedId) return null
 return (
  <div className="flex flex-wrap gap-2">
   <Link href={`/employer/monitor/${allowedId}`} target="_blank" rel="noopener noreferrer" className="cj-btn cj-btn-outline flex-1">
    <BarChart3 className="h-4 w-4" aria-hidden /> Job performance
   </Link>
   <Link href="/employer" target="_blank" rel="noopener noreferrer" className="cj-btn cj-btn-outline flex-1">
    Employer studio
   </Link>
  </div>
 )
}
