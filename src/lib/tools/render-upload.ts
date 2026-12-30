import { drawPhoto, photoScale, type CropFrame, type PhotoEdit, type PhotoSize } from "@/lib/photo-crop"
import { cleanInk } from "@/lib/tools/clean-ink"
import { fitJpeg, type FitResult, type SizeRange } from "@/lib/tools/fit-size"

export interface UploadLook {
  edit: PhotoEdit
  /** Keep the whole picture, with white around it. */
  isWhole: boolean
  isInkCleaned: boolean
  /** Printed under a photo when the notice asks for it. */
  caption: string[]
}

export interface PictureSource extends PhotoSize {
  source: HTMLCanvasElement
}

const CAPTION_LINE_SHARE = 0.09
/** Past this the picture has too few pixels and looks soft. */
const SOFT_FROM = 1.4

const captionHeight = (height: number, lines: number) => (lines === 0 ? 0 : Math.round(height * CAPTION_LINE_SHARE * (lines + 0.4)))

/** The part of the file the picture fills, above any caption. */
export function pictureFrame(size: PhotoSize, look: Pick<UploadLook, "isWhole" | "caption">): CropFrame {
  return { ratio: (size.height - captionHeight(size.height, look.caption.length)) / size.width, whole: look.isWhole }
}

export function isTooSmall(picture: PhotoSize, size: PhotoSize, look: UploadLook): boolean {
  return photoScale(look.edit, picture, pictureFrame(size, look)) * size.width > SOFT_FROM
}

function drawCaption(context: CanvasRenderingContext2D, size: PhotoSize, lines: string[]) {
  const strip = captionHeight(size.height, lines.length)
  const lineHeight = size.height * CAPTION_LINE_SHARE
  context.fillStyle = "#fff"
  context.fillRect(0, size.height - strip, size.width, strip)
  context.fillStyle = "#000"
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.font = `600 ${Math.round(lineHeight * 0.78)}px Arial, sans-serif`
  lines.forEach((line, index) => context.fillText(line, size.width / 2, size.height - strip + lineHeight * (index + 0.7), size.width * 0.96))
}

/** Draws the finished picture. The preview uses it too, so both look the same. */
export function drawUpload(canvas: HTMLCanvasElement, picture: PictureSource, size: PhotoSize, look: UploadLook): void {
  const area = document.createElement("canvas")
  area.width = size.width
  area.height = size.height - captionHeight(size.height, look.caption.length)
  drawPhoto(area, picture.source, picture, look.edit, look.isWhole)
  if (look.isInkCleaned) {
    const context = area.getContext("2d")!
    const image = context.getImageData(0, 0, area.width, area.height)
    cleanInk(image.data, area.width, area.height)
    context.putImageData(image, 0, 0)
  }
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas is not supported")
  context.drawImage(area, 0, 0)
  if (look.caption.length > 0) drawCaption(context, size, look.caption)
}

export async function makeUpload(picture: PictureSource, size: PhotoSize, look: UploadLook, range: SizeRange, dpi: number): Promise<FitResult> {
  const canvas = document.createElement("canvas")
  drawUpload(canvas, picture, size, look)
  const encode = async (quality: number) => {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
    if (!blob) throw new Error("Could not create the picture")
    return new Uint8Array(await blob.arrayBuffer())
  }
  return fitJpeg(encode, range, dpi)
}
