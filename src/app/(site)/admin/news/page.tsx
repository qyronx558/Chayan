"use client"

import { useQuery } from "@tanstack/react-query"
import { useSession } from "next-auth/react"
import { PageHeader } from "@/components/admin/PageHeader"
import { Skeleton } from "@/components/ui/skeleton"
import { fetcher } from "@/lib/api"
import type { NewsSettings } from "@/lib/news/settings"
import type { NewsRow } from "@/lib/news/store"
import { isSuperAdmin } from "@/lib/roles"
import { NewsControls } from "./NewsControls"
import { NewsList } from "./NewsList"

interface NewsOverview {
  settings: NewsSettings
  publishedToday: number
  stories: NewsRow[]
}

export default function AdminNews() {
  const { data: session, status } = useSession()
  const canManage = isSuperAdmin(session?.user?.role)
  const { data, isError, refetch } = useQuery({ queryKey: ["admin-news"], queryFn: () => fetcher<NewsOverview>("/api/admin/news"), enabled: canManage })

  if (status !== "loading" && !canManage) return <p>Only super admins can manage news.</p>
  if (isError) {
    return (
      <p role="alert">
        The news settings could not be loaded. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
      </p>
    )
  }
  if (!data) return <Skeleton className="h-96" />

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: "Content" }, { label: "News" }]}
        title="News"
        description="The newsroom writes news for QuickX, checks it against its sources and publishes it without asking. Subscribers get no alerts for it."
      />
      <NewsControls key={`${data.settings.enabled}-${data.settings.maxPerDay}`} settings={data.settings} publishedToday={data.publishedToday} />
      <NewsList stories={data.stories} />
    </div>
  )
}
