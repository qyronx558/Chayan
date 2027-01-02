"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

interface Preview {
  title: string
  meaning: string
  top: number
  left: number
}

const CARD_WIDTH_PX = 320
const GAP_PX = 6
/** Long enough to move the pointer from the link to the card, or across a link without opening it. */
const DELAY_MS = 180

function termLinkOf(target: EventTarget | null): HTMLAnchorElement | null {
  return target instanceof Element ? target.closest<HTMLAnchorElement>("a[data-term-meaning]") : null
}

function previewOf(link: HTMLAnchorElement, container: HTMLElement): Preview {
  const box = container.getBoundingClientRect()
  const [line] = link.getClientRects()
  return {
    title: link.dataset.termTitle ?? "",
    meaning: link.dataset.termMeaning ?? "",
    top: line.bottom - box.top + GAP_PX,
    left: Math.max(0, Math.min(line.left - box.left, box.width - CARD_WIDTH_PX)),
  }
}

/** Explains a linked term in a small card when a mouse or the keyboard reaches it. On a phone the link just opens. */
export function TermPreview({ children }: { children: ReactNode }) {
  const container = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [preview, setPreview] = useState<Preview | null>(null)

  const schedule = (next: () => Preview | null) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setPreview(next()), DELAY_MS)
  }
  const openFor = (target: EventTarget | null) => {
    const link = termLinkOf(target)
    if (link && container.current) schedule(() => container.current && previewOf(link, container.current))
  }
  const close = () => schedule(() => null)

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && setPreview(null)
    document.addEventListener("keydown", closeOnEscape)
    return () => {
      document.removeEventListener("keydown", closeOnEscape)
      clearTimeout(timer.current)
    }
  }, [])

  return (
    <div
      ref={container}
      data-article-body
      className="relative"
      onPointerOver={(event) => event.pointerType === "mouse" && openFor(event.target)}
      onPointerOut={(event) => event.pointerType === "mouse" && termLinkOf(event.target) && close()}
      onFocus={(event) => event.target.matches(":focus-visible") && openFor(event.target)}
      onBlur={close}
    >
      {children}
      <div aria-live="polite">
        {preview && (
          <div
            className="qx-term-card"
            style={{ top: preview.top, left: preview.left }}
            onPointerEnter={() => clearTimeout(timer.current)}
            onPointerLeave={close}
          >
            <p>{preview.meaning}</p>
            <p>{preview.title}</p>
          </div>
        )}
      </div>
    </div>
  )
}
