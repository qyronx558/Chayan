import { padTo, setDensity } from "@/lib/tools/jpeg"

export interface SizeRange {
  minKb: number
  maxKb: number
}

export type FitResult = { ok: true; bytes: Uint8Array<ArrayBuffer>; quality: number } | { ok: false; smallestKb: number }

/** Below this a face or a signature turns blocky. */
const LOWEST_QUALITY = 0.4
const HIGHEST_QUALITY = 0.96
const SEARCH_STEPS = 7

/** Forms count a KB as 1000 or 1024 bytes. Staying inside both keeps the file valid either way. */
export function byteRange({ minKb, maxKb }: SizeRange) {
  return { min: minKb * 1024, max: maxKb * 1000 }
}

export const toKb = (bytes: number) => Math.round((bytes / 1024) * 10) / 10

/** The best quality whose file stays inside the range; small files are padded up to the minimum. */
export async function fitJpeg(encode: (quality: number) => Promise<Uint8Array<ArrayBuffer>>, range: SizeRange, dpi: number): Promise<FitResult> {
  const { min, max } = byteRange(range)
  const finish = (bytes: Uint8Array<ArrayBuffer>, quality: number): FitResult => ({ ok: true, bytes: padTo(setDensity(bytes, dpi), min), quality })

  const best = await encode(HIGHEST_QUALITY)
  if (best.length <= max) return finish(best, HIGHEST_QUALITY)
  let [low, high] = [LOWEST_QUALITY, HIGHEST_QUALITY]
  let fitting = await encode(LOWEST_QUALITY)
  if (fitting.length > max) return { ok: false, smallestKb: toKb(fitting.length) }
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const middle = (low + high) / 2
    const bytes = await encode(middle)
    if (bytes.length <= max) [low, fitting] = [middle, bytes]
    else high = middle
  }
  return finish(fitting, low)
}
