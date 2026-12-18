/**
 * Geometry and drawing for the profile photo editor. The preview and the saved
 * file are both drawn by `drawPhoto`, so what is shown is what gets saved.
 * Offsets are fractions of the square crop, measured from its centre.
 */

export interface PhotoEdit {
  zoom: number
  /** Quarter turns clockwise, 0 to 3. */
  quarter: number
  /** Fine rotation in degrees. */
  tilt: number
  mirror: boolean
  x: number
  y: number
  brightness: number
  contrast: number
  colour: number
}

export interface PhotoSize {
  width: number
  height: number
}

export const MAX_ZOOM = 4
export const MAX_TILT = 45

export const INITIAL_EDIT: PhotoEdit = { zoom: 1, quarter: 0, tilt: 0, mirror: false, x: 0, y: 0, brightness: 0, contrast: 0, colour: 0 }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const angleOf = (e: PhotoEdit) => ((e.quarter * 90 + e.tilt) * Math.PI) / 180

/** Side of the box that holds the crop square once it is turned into the photo's own axes. */
const turnedSide = (angle: number) => Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))

/** Photo pixels to crop units: at zoom 1 the photo just covers the crop, with no empty corners. */
export function photoScale(edit: PhotoEdit, size: PhotoSize): number {
  return (turnedSide(angleOf(edit)) / Math.min(size.width, size.height)) * edit.zoom
}

function rotate(x: number, y: number, angle: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/** Moves the photo back when an offset would leave part of the crop empty. */
function keepCovered(edit: PhotoEdit, size: PhotoSize): PhotoEdit {
  const angle = angleOf(edit)
  const scale = photoScale(edit, size)
  const reach = turnedSide(angle) / 2
  const maxX = Math.max(0, (scale * size.width) / 2 - reach)
  const maxY = Math.max(0, (scale * size.height) / 2 - reach)
  const own = rotate(edit.x, edit.y, -angle)
  const back = rotate(clamp(own.x, -maxX, maxX), clamp(own.y, -maxY, maxY), angle)
  return { ...edit, x: back.x, y: back.y }
}

/** Zooms or turns the photo around the middle of the crop. */
export function changeEdit(edit: PhotoEdit, patch: Partial<Omit<PhotoEdit, "x" | "y">>, size: PhotoSize): PhotoEdit {
  const next = { ...edit, ...patch }
  next.zoom = clamp(next.zoom, 1, MAX_ZOOM)
  next.tilt = clamp(next.tilt, -MAX_TILT, MAX_TILT)
  next.quarter = ((next.quarter % 4) + 4) % 4
  const grow = photoScale(next, size) / photoScale(edit, size)
  const moved = rotate(edit.x * grow, edit.y * grow, angleOf(next) - angleOf(edit))
  return keepCovered({ ...next, ...moved }, size)
}

/** Moves the photo by a distance seen on screen, as a fraction of the crop. */
export function moveEdit(edit: PhotoEdit, dx: number, dy: number, size: PhotoSize): PhotoEdit {
  return keepCovered({ ...edit, x: edit.x + (edit.mirror ? -dx : dx), y: edit.y + dy }, size)
}

/** Brightness, contrast and colour, pixel by pixel: canvas filters do not work in every browser. */
export function applyTone(pixels: Uint8ClampedArray, edit: Pick<PhotoEdit, "brightness" | "contrast" | "colour">) {
  const light = 1 + edit.brightness / 100
  const contrast = 1 + edit.contrast / 100
  const colour = 1 + edit.colour / 100
  for (let i = 0; i < pixels.length; i += 4) {
    const r = (pixels[i] * light - 128) * contrast + 128
    const g = (pixels[i + 1] * light - 128) * contrast + 128
    const b = (pixels[i + 2] * light - 128) * contrast + 128
    const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b
    pixels[i] = grey + (r - grey) * colour
    pixels[i + 1] = grey + (g - grey) * colour
    pixels[i + 2] = grey + (b - grey) * colour
  }
}

export function drawPhoto(canvas: HTMLCanvasElement, source: CanvasImageSource, size: PhotoSize, edit: PhotoEdit) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) throw new Error("Canvas is not supported")
  const side = canvas.width
  const scale = photoScale(edit, size) * side
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // Transparent photos would turn black as a JPEG.
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, side, side)
  ctx.imageSmoothingQuality = "high"
  ctx.translate(side / 2, side / 2)
  if (edit.mirror) ctx.scale(-1, 1)
  ctx.translate(edit.x * side, edit.y * side)
  ctx.rotate(angleOf(edit))
  ctx.scale(scale, scale)
  ctx.drawImage(source, -size.width / 2, -size.height / 2, size.width, size.height)
  if (edit.brightness || edit.contrast || edit.colour) {
    const image = ctx.getImageData(0, 0, side, side)
    applyTone(image.data, edit)
    ctx.putImageData(image, 0, 0)
  }
}
