import type { Metadata } from "next"
import { BreadcrumbNav } from "@/components/layout/BreadcrumbNav"
import { FollowingList } from "@/components/push/FollowingList"
import { isFeatureEnabled } from "@/lib/features"
import "@/app/landing.css"

export const metadata: Metadata = {
  title: "Following",
  description: "Jobs and exams this device gets alerts for.",
  robots: { index: false, follow: true },
}

export default function FollowingPage() {
  const isLaunched = isFeatureEnabled("pushAlerts")
  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container !max-w-3xl pb-16 pt-5 sm:pt-8">
        <BreadcrumbNav segments={[{ label: "Following", href: "/following" }]} />
        <h1 className="cj-title mt-5 text-foreground">Following</h1>
        <p className="mb-6 mt-2 text-muted-foreground">
          {isLaunched
            ? "This device gets alerts for these pages. Each phone or computer has its own list."
            : "Alerts for jobs and exams are coming soon. You will be able to follow a page and hear about it on this device."}
        </p>
        {isLaunched && <FollowingList />}
      </div>
    </div>
  )
}
