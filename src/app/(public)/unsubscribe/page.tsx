import type { Metadata } from "next"
import { readUnsubscribeParams } from "@/lib/email-layout"
import { UnsubscribeCard } from "./unsubscribe-card"
import "@/app/landing.css"

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } }

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams
  const params = new URLSearchParams()
  for (const key of ["e", "t"]) if (typeof raw[key] === "string") params.set(key, raw[key] as string)
  const email = readUnsubscribeParams(params)
  return (
    <div className="cj-home flex min-h-[70vh] items-center justify-center px-4 py-12">
      <UnsubscribeCard email={email} query={params.toString()} />
    </div>
  )
}
