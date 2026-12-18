"use client"

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { FlipHorizontal2, RotateCcw, RotateCw, Undo2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ACCOUNT_DIALOG, Spinner } from "@/components/account/ui"
import { changeEdit, drawPhoto, INITIAL_EDIT, MAX_TILT, MAX_ZOOM, moveEdit, type PhotoEdit, type PhotoSize } from "@/lib/photo-crop"

export interface OpenPhoto extends PhotoSize {
  /** Differs for every opened file, so the editor starts fresh on each one. */
  id: string
  source: HTMLCanvasElement
}

const PREVIEW_PIXELS = 576
const SAVED_PIXELS = 512
/** Phone photos are huge; this is plenty for a 512 px crop at full zoom. */
const WORKING_PIXELS = 2048

/** Reads an image file into a canvas the editor can draw from. Throws when it is not a readable image. */
export async function openPhoto(file: Blob): Promise<OpenPhoto> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const shrink = Math.min(1, WORKING_PIXELS / Math.max(image.naturalWidth, image.naturalHeight))
    const source = document.createElement("canvas")
    source.width = Math.max(1, Math.round(image.naturalWidth * shrink))
    source.height = Math.max(1, Math.round(image.naturalHeight * shrink))
    const ctx = source.getContext("2d")
    if (!ctx) throw new Error("Canvas is not supported")
    ctx.drawImage(image, 0, 0, source.width, source.height)
    return { id: url, source, width: source.width, height: source.height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function cropToFile(photo: OpenPhoto, edit: PhotoEdit): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = SAVED_PIXELS
  drawPhoto(canvas, photo.source, photo, edit)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92))
  if (!blob) throw new Error("Could not create the image")
  return blob
}

const ADJUSTMENTS = [
  { key: "brightness", label: "Brightness" },
  { key: "contrast", label: "Contrast" },
  { key: "colour", label: "Colour" },
] as const

/** Crop, turn and adjust a photo, then upload it. Mount it only while a photo is open. */
export function PhotoEditor({ photo, onClose, onPickAnother, onSaved }: { photo: OpenPhoto; onClose: () => void; onPickAnother: () => void; onSaved: (url: string) => void }) {
  const [edit, setEdit] = useState(INITIAL_EDIT)
  const [panel, setPanel] = useState<"crop" | "adjust">("crop")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  const change = useCallback((patch: Parameters<typeof changeEdit>[1]) => setEdit((e) => changeEdit(e, patch, photo)), [photo])
  const zoomBy = useCallback((factor: number) => setEdit((e) => changeEdit(e, { zoom: e.zoom * factor }, photo)), [photo])

  // The dialog mounts its content later, so draw as soon as the canvas appears and on every change.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (canvasRef.current) drawPhoto(canvasRef.current, photo.source, photo, edit)
    })
    return () => cancelAnimationFrame(id)
  }, [photo, edit])

  // React listens to the wheel passively, which would scroll the dialog instead of zooming.
  const attachCanvas = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      canvasRef.current = canvas
      if (!canvas) return
      const onWheel = (event: WheelEvent) => {
        event.preventDefault()
        zoomBy(Math.exp(-event.deltaY / 500))
      }
      canvas.addEventListener("wheel", onWheel, { passive: false })
      return () => {
        canvas.removeEventListener("wheel", onWheel)
        canvasRef.current = null
      }
    },
    [zoomBy]
  )

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    const now = { x: event.clientX, y: event.clientY }
    const side = event.currentTarget.clientWidth
    const fingers = pointers.current.size
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, now)
    // With two fingers each one carries half of the movement, and their distance sets the zoom.
    setEdit((e) => moveEdit(e, (now.x - before.x) / side / fingers, (now.y - before.y) / side / fingers, photo))
    if (other && fingers === 2) {
      const gap = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y)
      if (gap(before) > 0) zoomBy(gap(now) / gap(before))
    }
  }

  function onPointerEnd(event: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(event.pointerId)
  }

  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const step = 0.03
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = moves[event.key]
    if (move) setEdit((e) => moveEdit(e, ...move, photo))
    else if (event.key === "+" || event.key === "=") zoomBy(1.1)
    else if (event.key === "-") zoomBy(1 / 1.1)
    else return
    event.preventDefault()
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const form = new FormData()
      form.append("file", await cropToFile(photo, edit), "avatar.jpg")
      const res = await fetch("/api/users/me/avatar", { method: "POST", body: form })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.url) {
        setError(json?.error || "The photo was not saved. Please try again.")
        return
      }
      onSaved(json.url)
    } catch {
      setError("The photo was not saved. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className={ACCOUNT_DIALOG}>
        <DialogTitle className="cj-h3 !text-lg pr-8">Edit photo</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">Drag to move, pinch or scroll to zoom.</DialogDescription>

        <div className="relative mx-auto mt-4 aspect-square w-full max-w-[17rem] overflow-hidden rounded-[20px]">
          <canvas
            ref={attachCanvas}
            width={PREVIEW_PIXELS}
            height={PREVIEW_PIXELS}
            tabIndex={0}
            role="application"
            aria-label="Photo. Use the arrow keys to move it, plus and minus to zoom."
            className="block h-full w-full cursor-grab touch-none select-none rounded-[20px] outline-offset-2 active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onKeyDown={onKeyDown}
          />
          <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_100vmax_rgb(0_0_0/.55)] ring-2 ring-white" />
        </div>

        <div className="mt-5 flex justify-center">
          <div role="group" aria-label="Tools" className="cj-tabs">
            <button type="button" aria-pressed={panel === "crop"} onClick={() => setPanel("crop")} className="cj-tab">
              Crop
            </button>
            <button type="button" aria-pressed={panel === "adjust"} onClick={() => setPanel("adjust")} className="cj-tab">
              Adjust
            </button>
          </div>
        </div>

        <div className="mt-4 min-h-[10.5rem] space-y-3.5">
          {panel === "crop" ? (
            <>
              <Slider label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={edit.zoom} display={`${Math.round(edit.zoom * 100)}%`} onChange={(zoom) => change({ zoom })} />
              <Slider label="Straighten" min={-MAX_TILT} max={MAX_TILT} step={1} value={edit.tilt} display={`${edit.tilt}°`} onChange={(tilt) => change({ tilt })} />
              <div className="flex flex-wrap justify-center gap-2">
                <Tool label="Rotate left" icon={RotateCcw} onClick={() => change({ quarter: edit.quarter - 1 })} />
                <Tool label="Rotate right" icon={RotateCw} onClick={() => change({ quarter: edit.quarter + 1 })} />
                <Tool label="Flip" icon={FlipHorizontal2} onClick={() => setEdit((e) => ({ ...e, mirror: !e.mirror }))} />
                <Tool label="Reset" icon={Undo2} onClick={() => setEdit(INITIAL_EDIT)} />
              </div>
            </>
          ) : (
            ADJUSTMENTS.map(({ key, label }) => (
              <Slider key={key} label={label} min={-50} max={50} step={1} value={edit[key]} display={edit[key] > 0 ? `+${edit[key]}` : String(edit[key])} onChange={(v) => change({ [key]: v })} />
            ))
          )}
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-brick">
            {error}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" className="cj-btn cj-btn-outline !px-3" disabled={saving} onClick={onPickAnother}>
            Choose another
          </button>
          <button type="button" className="cj-btn cj-btn-primary !px-3 disabled:opacity-60" disabled={saving} onClick={save}>
            {saving && <Spinner />}
            {saving ? "Saving" : "Save photo"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Tool({ label, icon: Icon, onClick }: { label: string; icon: typeof RotateCw; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="cj-icon-btn border">
      <Icon className="h-[18px] w-[18px]" aria-hidden />
    </button>
  )
}

function Slider({ label, display, onChange, ...range }: { label: string; min: number; max: number; step: number; value: number; display: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">{display}</span>
      </span>
      <input type="range" {...range} aria-valuetext={display} onChange={(e) => onChange(Number(e.target.value))} className="h-7 w-full cursor-pointer accent-[var(--color-ink)]" />
    </label>
  )
}
