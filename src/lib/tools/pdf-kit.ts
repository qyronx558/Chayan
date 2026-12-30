import type { PDFDocument as PdfDocument } from "pdf-lib"
import type { PDFDocumentProxy } from "pdfjs-dist"
import { loadPdfjs } from "@/lib/pdfjs"
import { byteRange, toKb } from "@/lib/tools/fit-size"

/** One page in the order the visitor arranged, from a PDF or a photo. */
export interface KitPage {
  id: string
  source: KitSource
  /** Page number inside a PDF, from 0. Always 0 for a photo. */
  index: number
  /** Extra turn in degrees, clockwise: 0, 90, 180 or 270. */
  turn: number
  thumbnail: string
}

export type KitSource = { kind: "pdf"; name: string; bytes: Uint8Array<ArrayBuffer>; reader: PDFDocumentProxy } | { kind: "photo"; name: string; canvas: HTMLCanvasElement }

export type BuildResult =
  | { status: "done"; bytes: Uint8Array; isRedrawn: boolean }
  /** Only drawing the PDF pages as pictures can make it smaller, and that needs a yes. */
  | { status: "needs-redraw"; smallestKb: number }
  | { status: "too-big"; smallestKb: number }

export class LockedPdfError extends Error {}
export class DamagedPdfError extends Error {}

const POINTS_PER_INCH = 72
const A4 = { short: 595.28, long: 841.89 }
const PHOTO_MARGIN = 24
const THUMBNAIL_WIDTH = 220

interface DrawLevel {
  dpi: number
  quality: number
}

const FULL_LEVEL: DrawLevel = { dpi: 200, quality: 0.88 }
/** Tried in turn, clearest first. Under the last one, small print stops being readable. */
const SMALLER_LEVELS: DrawLevel[] = [
  { dpi: 170, quality: 0.75 },
  { dpi: 150, quality: 0.65 },
  { dpi: 130, quality: 0.6 },
  { dpi: 115, quality: 0.5 },
  { dpi: 100, quality: 0.45 },
]

async function jpegOf(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
  if (!blob) throw new Error("Could not create the picture")
  return new Uint8Array(await blob.arrayBuffer())
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas is not supported")
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, context }
}

/** Opens a PDF for reading, or says plainly why it cannot be used. */
export async function openPdf(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<Extract<KitSource, { kind: "pdf" }>> {
  const [{ PDFDocument }, pdfjs] = await Promise.all([import("pdf-lib"), loadPdfjs()])
  const parsed = await PDFDocument.load(bytes, { ignoreEncryption: true }).catch(() => {
    throw new DamagedPdfError(name)
  })
  if (parsed.isEncrypted) throw new LockedPdfError(name)
  try {
    // The reader takes over the buffer it is given, so it gets its own copy.
    const reader = await pdfjs.getDocument({ data: bytes.slice() }).promise
    return { kind: "pdf", name, bytes, reader }
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw new LockedPdfError(name)
    throw new DamagedPdfError(name)
  }
}

async function drawPdfPage(source: Extract<KitSource, { kind: "pdf" }>, index: number, turn: number, scaleFor: (width: number) => number) {
  const page = await source.reader.getPage(index + 1)
  const rotation = (page.rotate + turn) % 360
  const natural = page.getViewport({ scale: 1, rotation })
  const viewport = page.getViewport({ scale: scaleFor(natural.width), rotation })
  const { canvas, context } = newCanvas(viewport.width, viewport.height)
  await page.render({ canvasContext: context, viewport }).promise
  page.cleanup()
  return { canvas, width: natural.width, height: natural.height }
}

function drawPhotoPage(photo: HTMLCanvasElement, turn: number, longestSide: number): HTMLCanvasElement {
  const isSideways = turn % 180 !== 0
  const scale = Math.min(1, longestSide / Math.max(photo.width, photo.height))
  const [width, height] = [photo.width * scale, photo.height * scale]
  const { canvas, context } = newCanvas(isSideways ? height : width, isSideways ? width : height)
  context.imageSmoothingQuality = "high"
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((turn * Math.PI) / 180)
  context.drawImage(photo, -width / 2, -height / 2, width, height)
  return canvas
}

export async function thumbnailOf(source: KitSource, index: number): Promise<string> {
  const canvas = source.kind === "photo" ? drawPhotoPage(source.canvas, 0, THUMBNAIL_WIDTH * 1.4) : (await drawPdfPage(source, index, 0, (width) => THUMBNAIL_WIDTH / width)).canvas
  return canvas.toDataURL("image/jpeg", 0.75)
}

/** Centres a photo on an A4 sheet turned the way the photo is. */
async function addPhotoPage(pdf: PdfDocument, page: KitPage, photo: HTMLCanvasElement, level: DrawLevel) {
  const canvas = drawPhotoPage(photo, page.turn, (A4.long / POINTS_PER_INCH) * level.dpi)
  const image = await pdf.embedJpg(await jpegOf(canvas, level.quality))
  const isWide = canvas.width > canvas.height
  const [sheetWidth, sheetHeight] = isWide ? [A4.long, A4.short] : [A4.short, A4.long]
  const scale = Math.min((sheetWidth - PHOTO_MARGIN * 2) / image.width, (sheetHeight - PHOTO_MARGIN * 2) / image.height)
  const [width, height] = [image.width * scale, image.height * scale]
  pdf.addPage([sheetWidth, sheetHeight]).drawImage(image, { x: (sheetWidth - width) / 2, y: (sheetHeight - height) / 2, width, height })
}

async function addRedrawnPage(pdf: PdfDocument, page: KitPage, source: Extract<KitSource, { kind: "pdf" }>, level: DrawLevel) {
  const drawn = await drawPdfPage(source, page.index, page.turn, () => level.dpi / POINTS_PER_INCH)
  const image = await pdf.embedJpg(await jpegOf(drawn.canvas, level.quality))
  pdf.addPage([drawn.width, drawn.height]).drawImage(image, { x: 0, y: 0, width: drawn.width, height: drawn.height })
}

/** Copies PDF pages as they are; text stays selectable. */
async function addCopiedPage(pdf: PdfDocument, page: KitPage, original: PdfDocument) {
  const { degrees } = await import("pdf-lib")
  const [copy] = await pdf.copyPages(original, [page.index])
  copy.setRotation(degrees((copy.getRotation().angle + page.turn) % 360))
  pdf.addPage(copy)
}

async function assemble(pages: KitPage[], level: DrawLevel, shouldRedraw: boolean): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib")
  const pdf = await PDFDocument.create()
  const originals = new Map<KitSource, PdfDocument>()
  for (const page of pages) {
    const { source } = page
    if (source.kind === "photo") {
      await addPhotoPage(pdf, page, source.canvas, level)
    } else if (shouldRedraw) {
      await addRedrawnPage(pdf, page, source, level)
    } else {
      const original = originals.get(source) ?? (await PDFDocument.load(source.bytes))
      originals.set(source, original)
      await addCopiedPage(pdf, page, original)
    }
  }
  return pdf.save({ useObjectStreams: true })
}

/**
 * Writes the pages into one PDF. With a limit, it keeps PDF pages as they are for
 * as long as possible and never goes below a readable level.
 */
export async function buildPdf(pages: KitPage[], maxKb: number | null, canRedraw: boolean): Promise<BuildResult> {
  const exact = await assemble(pages, FULL_LEVEL, false)
  const maxBytes = maxKb === null ? Infinity : byteRange({ minKb: 0, maxKb }).max
  if (exact.length <= maxBytes) return { status: "done", bytes: exact, isRedrawn: false }

  const hasPdfPages = pages.some((page) => page.source.kind === "pdf")
  const hasPhotos = pages.some((page) => page.source.kind === "photo")
  let smallest = exact.length
  for (const shouldRedraw of [false, true]) {
    if (shouldRedraw ? !hasPdfPages : !hasPhotos) continue
    if (shouldRedraw && !canRedraw) return { status: "needs-redraw", smallestKb: toKb(smallest) }
    for (const level of SMALLER_LEVELS) {
      const bytes = await assemble(pages, level, shouldRedraw)
      if (bytes.length <= maxBytes) return { status: "done", bytes, isRedrawn: shouldRedraw }
      smallest = Math.min(smallest, bytes.length)
    }
  }
  return { status: "too-big", smallestKb: toKb(smallest) }
}
