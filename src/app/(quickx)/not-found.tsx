import type { Metadata } from "next"
import { EmptyPage } from "@/components/quickx/EmptyPage"

export const metadata: Metadata = { title: "Page not found", robots: { index: false } }

export default function NotFound() {
  return <EmptyPage title="We could not find that page" text="It may have moved, or the address may have a typing mistake. Search for the topic instead." />
}
