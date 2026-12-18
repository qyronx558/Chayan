"use client"
import { Button } from "@/components/ui/button"
import { useEffect } from "react"
import { NoAds } from "@/components/ads/NoAds"

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
      <NoAds />
      <h2 className="text-2xl font-bold">Something went wrong!</h2>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  )
}
