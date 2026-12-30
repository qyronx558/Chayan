import { expect, it } from "vitest"
import { cleanInk } from "@/lib/tools/clean-ink"

it("whitens shadowed paper and keeps the ink dark", () => {
  const [width, height] = [96, 72]
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
  const isInk = (x: number, y: number) => y === 36 && x > 10 && x < 86
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const paper = 230 - x
      pixels.fill(isInk(x, y) ? paper * 0.25 : paper, (y * width + x) * 4, (y * width + x) * 4 + 3)
    }
  }
  cleanInk(pixels, width, height)
  const at = (x: number, y: number) => pixels[(y * width + x) * 4]
  expect([at(3, 3), at(92, 3), at(50, 60)]).toEqual([255, 255, 255])
  expect([at(12, 36), at(50, 36), at(84, 36)].every((value) => value < 40)).toBe(true)
})
