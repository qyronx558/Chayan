"use client"

import { useEffect } from "react"

/**
 * Last-resort boundary for errors in the root layout. It replaces the whole
 * document, so it brings its own markup and styles and never shows the
 * error's message (in production that is only a generic text plus a digest
 * that matches the server log).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}>
        <title>Something went wrong</title>
        <style>{`
          :root { color-scheme: light dark; --bg: #faf8f3; --fg: #1c1917; --muted: #57534e; --btn: #1c1917; --btn-fg: #faf8f3; }
          @media (prefers-color-scheme: dark) { :root { --bg: #161412; --fg: #f5f5f4; --muted: #a8a29e; --btn: #f5f5f4; --btn-fg: #161412; } }
          body { background: var(--bg); color: var(--fg); }
        `}</style>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: "0 16px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong</h1>
          <p style={{ margin: 0, color: "var(--muted)", maxWidth: 420 }}>
            The page could not be loaded. Please try again in a moment.
          </p>
          <div style={{ display: "flex", gap: 12 }}>
            <button
              onClick={() => retry()}
              style={{ background: "var(--btn)", color: "var(--btn-fg)", border: 0, borderRadius: 8, padding: "10px 18px", fontSize: 15, cursor: "pointer" }}
            >
              Try again
            </button>
            {/* A plain link: the app's router may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ color: "var(--fg)", padding: "10px 18px", fontSize: 15 }}>Go home</a>
          </div>
          {digest ? <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>Reference: {digest}</p> : null}
        </main>
      </body>
    </html>
  )
}
