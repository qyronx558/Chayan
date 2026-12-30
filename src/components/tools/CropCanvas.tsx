"use client"

import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react"
import { changeEdit, moveEdit, type CropFrame, type PhotoEdit, type PhotoSize } from "@/lib/photo-crop"
import { drawUpload, type PictureSource, type UploadLook } from "@/lib/tools/render-upload"

/** Small files are previewed larger, so a 140 pixel signature can still be judged. */
const PREVIEW_WIDTH = 560
const KEY_STEP = 0.03
const KEY_ZOOM = 1.1

type Change = (update: (edit: PhotoEdit) => PhotoEdit) => void

function previewSize(size: PhotoSize): PhotoSize {
  const grow = Math.max(1, PREVIEW_WIDTH / size.width)
  return { width: Math.round(size.width * grow), height: Math.round(size.height * grow) }
}

/** The finished picture, live. Drag to move, pinch, scroll or use the keyboard to zoom. */
export function CropCanvas({ picture, size, look, frame, onChange }: { picture: PictureSource; size: PhotoSize; look: UploadLook; frame: CropFrame; onChange: Change }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const { ratio, whole } = frame

  const zoomBy = useCallback((factor: number) => onChange((edit) => changeEdit(edit, { zoom: edit.zoom * factor }, picture, { ratio, whole })), [onChange, picture, ratio, whole])

  useEffect(() => {
    const request = requestAnimationFrame(() => {
      if (canvasRef.current) drawUpload(canvasRef.current, picture, previewSize(size), look)
    })
    return () => cancelAnimationFrame(request)
  }, [picture, size, look])

  // React listens to the wheel passively, which would scroll the page instead of zooming.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && document.activeElement !== canvas) return
      event.preventDefault()
      zoomBy(Math.exp(-event.deltaY / 500))
    }
    canvas.addEventListener("wheel", onWheel, { passive: false })
    return () => canvas.removeEventListener("wheel", onWheel)
  }, [zoomBy])

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    const now = { x: event.clientX, y: event.clientY }
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    const share = event.currentTarget.clientWidth * pointers.current.size
    pointers.current.set(event.pointerId, now)
    onChange((edit) => moveEdit(edit, (now.x - before.x) / share, (now.y - before.y) / share, picture, frame))
    if (!other) return
    const gap = (point: { x: number; y: number }) => Math.hypot(point.x - other.x, point.y - other.y)
    if (gap(before) > 0) zoomBy(gap(now) / gap(before))
  }

  function onKeyDown(event: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] }
    const move = moves[event.key]
    if (move) onChange((edit) => moveEdit(edit, ...move, picture, frame))
    else if (event.key === "+" || event.key === "=") zoomBy(KEY_ZOOM)
    else if (event.key === "-") zoomBy(1 / KEY_ZOOM)
    else return
    event.preventDefault()
  }

  const release = (event: PointerEvent) => pointers.current.delete(event.pointerId)
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Preview. Use the arrow keys to move the picture, plus and minus to zoom."
      tabIndex={0}
      style={{ aspectRatio: `${size.width} / ${size.height}`, maxHeight: "22rem", maxWidth: "100%" }}
      className="mx-auto block touch-none cursor-grab rounded-[4px] bg-white shadow-[var(--cj-shadow)] active:cursor-grabbing"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      }}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={onKeyDown}
    />
  )
}
