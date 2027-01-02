import type { Metadata } from "next"
import { Libre_Franklin, Zilla_Slab } from "next/font/google"
import "./globals.css"
import { Button } from "@/components/ui/button"
import { siteConfig } from "@/lib/constants"

const zilla = Zilla_Slab({ subsets: ["latin"], weight: ["700"], variable: "--font-zilla", display: "swap" })
const franklin = Libre_Franklin({ subsets: ["latin"], weight: ["500"], variable: "--font-franklin", display: "swap" })

export const metadata: Metadata = {
  title: `Page not found | ${siteConfig.name}`,
  robots: { index: false },
}

/** Shown for an address that matches no route. Two root layouts exist, so this page brings its own document. */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={`${zilla.variable} ${franklin.variable}`}>
      <body>
        <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-2xl font-bold">Page not found</h1>
          <p className="max-w-md text-muted-foreground">This page may have moved, or the notice may have been taken down. Try the home page or search for it.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- this page sits outside every layout, so the link must load a full page */}
              <a href="/">Go to the home page</a>
            </Button>
            <Button asChild variant="outline">
              <a href="/search">Search</a>
            </Button>
          </div>
        </main>
      </body>
    </html>
  )
}
