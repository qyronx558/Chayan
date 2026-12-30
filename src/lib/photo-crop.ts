/**
 * Geometry and drawing for the photo editors. The preview and the saved file are
 * both drawn by `drawPhoto`, so what is shown is what gets saved. Offsets are
 * fractions of the crop's width, measured from its centre.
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

export interface CropFrame {
  /** Height of the crop divided by its width. */
  ratio: number
  /** Show all of the photo, with white at the sides, instead of filling the crop. */
  whole: boolean
}

const SQUARE: CropFrame = { ratio: 1, whole: false }

export const MAX_ZOOM = 4
export const MAX_TILT = 45

export const INITIAL_EDIT: PhotoEdit = { zoom: 1, quarter: 0, tilt: 0, mirror: false, x: 0, y: 0, brightness: 0, contrast: 0, colour: 0 }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const angleOf = (e: PhotoEdit) => ((e.quarter * 90 + e.tilt) * Math.PI) / 180

/** The box that holds a rectangle once it is turned. */
function turnedBox(width: number, height: number, angle: number): PhotoSize {
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  return { width: cos * width + sin * height, height: sin * width + cos * height }
}

/** Photo pixels to crop units: at zoom 1 the photo just covers the crop, or just fits inside it. */
export function photoScale(edit: PhotoEdit, size: PhotoSize, frame: CropFrame = SQUARE): number {
  const angle = angleOf(edit)
  if (frame.whole) {
    const photo = turnedBox(size.width, size.height, angle)
    return Math.min(1 / photo.width, frame.ratio / photo.height) * edit.zoom
  }
  const crop = turnedBox(1, frame.ratio, angle)
  return Math.max(crop.width / size.width, crop.height / size.height) * edit.zoom
}

function rotate(x: number, y: number, angle: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/** Moves the photo back when an offset would leave part of the crop empty for no reason. */
function keepCovered(edit: PhotoEdit, size: PhotoSize, frame: CropFrame): PhotoEdit {
  const angle = angleOf(edit)
  const scale = photoScale(edit, size, frame)
  const crop = turnedBox(1, frame.ratio, angle)
  const maxX = Math.max(0, (scale * size.width - crop.width) / 2)
  const maxY = Math.max(0, (scale * size.height - crop.height) / 2)
  const own = rotate(edit.x, edit.y, -angle)
  const back = rotate(clamp(own.x, -maxX, maxX), clamp(own.y, -maxY, maxY), angle)
  return { ...edit, x: back.x, y: back.y }
}

/** Zooms or turns the photo around the middle of the crop. */
export function changeEdit(edit: PhotoEdit, patch: Partial<Omit<PhotoEdit, "x" | "y">>, size: PhotoSize, frame: CropFrame = SQUARE): PhotoEdit {
  const next = { ...edit, ...patch }
  next.zoom = clamp(next.zoom, 1, MAX_ZOOM)
  next.tilt = clamp(next.tilt, -MAX_TILT, MAX_TILT)
  next.quarter = ((next.quarter % 4) + 4) % 4
  const grow = photoScale(next, size, frame) / photoScale(edit, size, frame)
  const moved = rotate(edit.x * grow, edit.y * grow, angleOf(next) - angleOf(edit))
  return keepCovered({ ...next, ...moved }, size, frame)
}

/** Moves the photo by a distance seen on screen, as a fraction of the crop. */
export function moveEdit(edit: PhotoEdit, dx: number, dy: number, size: PhotoSize, frame: CropFrame = SQUARE): PhotoEdit {
  return keepCovered({ ...edit, x: edit.x + (edit.mirror ? -dx : dx), y: edit.y + dy }, size, frame)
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

/** The canvas's own shape is the crop; `whole` leaves white around a photo of another shape. */
export function drawPhoto(canvas: HTMLCanvasElement, source: CanvasImageSource, size: PhotoSize, edit: PhotoEdit, whole = false) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) throw new Error("Canvas is not supported")
  const { width, height } = canvas
  const scale = photoScale(edit, size, { ratio: height / width, whole }) * width
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // Transparent photos would turn black as a JPEG.
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = "high"
  ctx.translate(width / 2, height / 2)
  if (edit.mirror) ctx.scale(-1, 1)
  ctx.translate(edit.x * width, edit.y * width)
  ctx.rotate(angleOf(edit))
  ctx.scale(scale, scale)
  ctx.drawImage(source, -size.width / 2, -size.height / 2, size.width, size.height)
  if (edit.brightness || edit.contrast || edit.colour) {
    const image = ctx.getImageData(0, 0, width, height)
    applyTone(image.data, edit)
    ctx.putImageData(image, 0, 0)
  }
}
