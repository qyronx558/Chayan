import type { ScreenPoint } from "@/lib/job-map/view"

/** Zooms by a factor (above 1 is closer) around a point; false when the globe can't zoom further that way. */
type ZoomBy = (factor: number, at: ScreenPoint) => boolean

const PINCH_SPEED = 0.01
const SCROLL_SPEED = 0.0025
const MAX_WHEEL_STEP = 80
const PIXELS_PER_LINE = 16
/** Wheel events closer together than this belong to one movement of the fingers. */
const SAME_GESTURE_MS = 250

/** Safari on a Mac reports a trackpad pinch with its own events. */
type SafariGestureEvent = UIEvent & { scale: number; clientX: number; clientY: number }

/**
 * Two-finger zoom: pinching or scrolling on a trackpad, a mouse wheel, and
 * pinching on a touch screen. A page scroll that merely passes over the globe
 * goes on, and so does scrolling down once the globe is fully zoomed out.
 */
export function listenForZoomGestures(canvas: HTMLCanvasElement, zoomBy: ZoomBy, signal: AbortSignal) {
  const active = { signal, passive: false }
  let lastPageScroll = -Infinity
  let lastGlobeGesture = -Infinity
  let fingersApart = 0
  let safariScale = 1

  const pointAt = (event: { clientX: number; clientY: number }): ScreenPoint => {
    const box = canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const onWheel = (event: WheelEvent) => {
    const isPinch = event.ctrlKey
    // When the fingers moved, not when a busy page got round to it.
    const now = event.timeStamp
    if (!isPinch && now - lastPageScroll < SAME_GESTURE_MS) return
    const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? PIXELS_PER_LINE : 1)
    const step = Math.max(-MAX_WHEEL_STEP, Math.min(MAX_WHEEL_STEP, pixels))
    const hasZoomed = step !== 0 && zoomBy(Math.exp(-step * (isPinch ? PINCH_SPEED : SCROLL_SPEED)), pointAt(event))
    // A long swipe that reaches the end of the zoom stays on the globe; the next one scrolls the page.
    const isGlobeGesture = isPinch || hasZoomed || now - lastGlobeGesture < SAME_GESTURE_MS
    if (!isGlobeGesture) return
    lastGlobeGesture = now
    event.preventDefault()
  }

  const distanceBetween = ([a, b]: TouchList | Touch[]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 2) return
    event.preventDefault()
    fingersApart = distanceBetween(event.touches)
  }
  const onTouchMove = (event: TouchEvent) => {
    if (event.touches.length !== 2 || fingersApart === 0) return
    if (event.cancelable) event.preventDefault()
    const [a, b] = event.touches
    const apart = distanceBetween(event.touches)
    zoomBy(apart / fingersApart, pointAt({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }))
    fingersApart = apart
  }

  const onSafariGesture = (event: Event) => {
    const { type, scale, clientX, clientY } = event as SafariGestureEvent
    event.preventDefault()
    if (type === "gesturechange") zoomBy(scale / safariScale, pointAt({ clientX, clientY }))
    safariScale = scale
  }

  window.addEventListener("scroll", (event) => { lastPageScroll = event.timeStamp }, { signal, passive: true })
  canvas.addEventListener("wheel", onWheel, active)
  canvas.addEventListener("touchstart", onTouchStart, active)
  canvas.addEventListener("touchmove", onTouchMove, active)
  // iPhones send these besides touch events, which already do the work there.
  if (navigator.maxTouchPoints === 0) {
    canvas.addEventListener("gesturestart", onSafariGesture, active)
    canvas.addEventListener("gesturechange", onSafariGesture, active)
  }
}
