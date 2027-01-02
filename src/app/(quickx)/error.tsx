"use client"

import { useEffect } from "react"
import { EmptyPage } from "@/components/quickx/EmptyPage"

export default function QuickXError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <EmptyPage title="This page did not load" text="Something went wrong on our side. Try again in a moment.">
      <button type="button" onClick={() => retry()} className="qx-btn qx-btn-solid">
        Try again
      </button>
    </EmptyPage>
  )
}
