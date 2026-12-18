"use client"

import { Bookmark, BookmarkCheck } from "lucide-react"
import { useDeviceValue } from "@/hooks/useDeviceValue"

/** Saves an article on this device. */
export function SaveButton({ slug, title }: { slug: string; title: string }) {
  const [value, setValue] = useDeviceValue(`ChayanJobs-saved-blog-${slug}`)
  const saved = value !== ""
  const Icon = saved ? BookmarkCheck : Bookmark

  return (
    <button type="button" aria-pressed={saved} onClick={() => setValue(saved ? "" : JSON.stringify({ title, at: Date.now() }))} className="cj-btn cj-btn-outline">
      <Icon className="h-4 w-4" aria-hidden />
      {saved ? "Saved" : "Save"}
    </button>
  )
}
