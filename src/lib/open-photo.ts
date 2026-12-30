import type { PhotoSize } from "@/lib/photo-crop"

export interface OpenPhoto extends PhotoSize {
  /** Differs for every opened file, so the editor starts fresh on each one. */
  id: string
  source: HTMLCanvasElement
}

/** Phone photos are huge; this is plenty for a small crop at full zoom. */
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
