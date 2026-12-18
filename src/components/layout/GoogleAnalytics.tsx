"use client"

import { usePathname, useSearchParams } from "next/navigation"
import Script from "next/script"
import { useEffect } from "react"

const GA_ID = process.env.NEXT_PUBLIC_GA_ID

function sendPageView(path: string) {
  window.gtag?.("config", GA_ID, { page_path: path })
}

export function GoogleAnalytics() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (!GA_ID) return
    const query = searchParams?.toString()
    sendPageView(query ? `${pathname}?${query}` : pathname)
  }, [pathname, searchParams])

  if (!GA_ID) return null

  return (
    <>
      <Script strategy="afterInteractive" src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} />
      <Script
        id="google-analytics"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `gtag('js', new Date()); gtag('config', '${GA_ID}', { page_path: window.location.pathname });`,
        }}
      />
    </>
  )
}
