"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/admin/button"
import { ConnectGuide } from "@/components/admin/claude/ConnectGuide"
import { ConnectionList } from "@/components/admin/claude/ConnectionList"
import type { ClaudeAccess } from "@/components/admin/claude/types"
import { PageHeader } from "@/components/admin/PageHeader"
import { Notice } from "@/components/admin/seo/autopilot/ui"
import { Skeleton } from "@/components/ui/skeleton"
import { fetcher } from "@/lib/api"
import { isSuperAdmin } from "@/lib/roles"

const QUERY_KEY = ["claude-access"]

export default function ClaudePage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const isAllowed = status === "authenticated" && isSuperAdmin(session.user.role)
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: () => fetcher<ClaudeAccess>("/api/admin/claude"), enabled: isAllowed })

  useEffect(() => {
    if (status !== "loading" && !isAllowed) router.replace("/admin/dashboard")
  }, [isAllowed, router, status])

  if (!isAllowed) return <Skeleton className="h-96" />

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "System" }, { label: "Claude" }]}
        title="Claude"
        description="Manage the site's content by chatting with Claude on your phone or computer. Claude never sees users' personal data."
      />
      {query.data ? <AccessPanel access={query.data} /> : query.isError ? <LoadError onRetry={() => query.refetch()} /> : <Skeleton className="h-96" />}
    </div>
  )
}

function AccessPanel({ access }: { access: ClaudeAccess }) {
  return (
    <>
      {!access.enabled && <Notice tone="warn">Claude is switched off on this server. Set CLAUDE_CONNECTOR_ENABLED to true in the server settings to turn it on.</Notice>}
      {!access.hasTwoFactor && (
        <Notice tone="warn">
          Turn on two-factor sign-in before you connect Claude.{" "}
          <Link href="/profile?tab=security" className="font-semibold underline underline-offset-4 hover:text-brick">
            Open security settings
          </Link>
        </Notice>
      )}
      <ConnectGuide address={access.address} />
      <ConnectionList connections={access.connections} queryKey={QUERY_KEY} />
    </>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Notice tone="alert">
      <p>We couldn&apos;t load your Claude connections. Claude itself is not affected.</p>
      <Button size="sm" variant="outline" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </Notice>
  )
}
