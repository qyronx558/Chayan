"use client"

import { Bookmark, BookmarkCheck } from "lucide-react"
import { useDeviceValue } from "@/hooks/useDeviceValue"

/** Saves an article on this device. */
export function SaveButton({ slug, title }: { slug: string; title: string }) {
  const [value, setValue] = useDeviceValue(`ChayanJobs-saved-blog-${slug}`)
  const saved = value !== ""
  const Icon = saved ? BookmarkCheck : Bookmark

  return (
    <button type="button" aria-pressed={saved} onClick={() => setValue(saved ? "" : JSON.stringify({ title, at: Date.now() }))} aria-label={saved ? "Remove from saved" : "Save article"} className="qx-icon-btn">
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  )
}
