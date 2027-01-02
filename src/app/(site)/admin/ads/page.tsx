"use client"

import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { AdsManager } from "@/components/admin/ads/AdsManager"
import { Button } from "@/components/admin/button"
import { PageHeader } from "@/components/admin/PageHeader"
import { Notice } from "@/components/admin/seo/autopilot/ui"
import { Skeleton } from "@/components/ui/skeleton"
import type { AdsSettings } from "@/lib/ads/settings"
import { fetcher } from "@/lib/api"
import { isSuperAdmin } from "@/lib/roles"

export default function AdsManagerPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const allowed = status === "authenticated" && isSuperAdmin(session.user.role)
  const query = useQuery({
    queryKey: ["ads-settings"],
    queryFn: () => fetcher<{ settings: AdsSettings }>("/api/admin/ads"),
    enabled: allowed,
    // A background refresh must never replace choices that are being edited.
    staleTime: Infinity,
    gcTime: 0,
  })

  useEffect(() => {
    if (status !== "loading" && !allowed) router.replace("/admin/dashboard")
  }, [allowed, router, status])

  if (!allowed) return <Skeleton className="h-96" />

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Manage" }, { label: "Ads manager" }]}
        title="Ads manager"
        description="Choose which ad shows where. Saved changes reach the live site in about two minutes, without a release."
      />
      {query.data ? (
        <AdsManager initial={query.data.settings} />
      ) : query.isError ? (
        <Notice tone="alert">
          <p>We couldn&apos;t load the ad settings. Ads on the site are not affected.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => query.refetch()}>
            Try again
          </Button>
        </Notice>
      ) : (
        <Skeleton className="h-96" />
      )}
    </div>
  )
}
