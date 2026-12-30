import { describe, expect, it } from "vitest"
import { byteRange, fitJpeg } from "@/lib/tools/fit-size"
import { padTo, setDensity } from "@/lib/tools/jpeg"

/** Start of image and a JFIF header, then filler. */
function jpegOf(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length).fill(7)
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 72, 0, 72, 0, 0])
  return bytes
}
const encoder = (full: number) => async (quality: number) => jpegOf(Math.round(full * quality))

describe("fitJpeg", () => {
  it("lands between the minimum and maximum, counted either way", async () => {
    for (const full of [3_000, 15_000, 30_000, 45_000]) {
      const result = await fitJpeg(encoder(full), { minKb: 10, maxKb: 20 }, 200)
      if (!result.ok) throw new Error("should fit")
      expect(result.bytes.length).toBeGreaterThanOrEqual(10 * 1024)
      expect(result.bytes.length).toBeLessThanOrEqual(20 * 1000)
    }
  })

  it("says so instead of ruining the picture", async () => {
    expect(await fitJpeg(encoder(100_000), { minKb: 10, maxKb: 20 }, 200)).toEqual({ ok: false, smallestKb: 39.1 })
  })

  it("leaves room for forms that count 1000 bytes to a KB", () => expect(byteRange({ minKb: 20, maxKb: 50 })).toEqual({ min: 20_480, max: 50_000 }))
})

describe("JPEG changes", () => {
  it("pads to the exact size after the header, keeping the picture data", () => {
    for (const target of [2_010, 80_000, 200_000]) {
      const padded = padTo(jpegOf(2_000), target)
      expect(padded.length - target).toBeLessThan(4)
      expect(padded.length).toBeGreaterThanOrEqual(target)
      expect([...padded.subarray(20, 22)]).toEqual([0xff, 0xfe])
      expect(padded.subarray(-1980).every((byte) => byte === 7)).toBe(true)
    }
    expect(padTo(jpegOf(2_000), 1_000)).toHaveLength(2_000)
  })

  it("writes the dots per inch", () => {
    expect([...setDensity(jpegOf(100), 300).subarray(13, 18)]).toEqual([1, 1, 44, 1, 44])
    expect(setDensity(new Uint8Array([1, 2, 3]), 300)).toEqual(new Uint8Array([1, 2, 3]))
  })
})
