import { describe, expect, it } from "vitest"
import { applyTone, changeEdit, INITIAL_EDIT, MAX_ZOOM, moveEdit, photoScale, type PhotoEdit } from "@/lib/photo-crop"

const wide = { width: 1200, height: 600 }

/** True when every corner of the crop square lies inside the photo. */
function covers(edit: PhotoEdit, size: typeof wide) {
  const angle = -((edit.quarter * 90 + edit.tilt) * Math.PI) / 180
  const scale = photoScale(edit, size)
  return [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].every(([px, py]) => {
    const x = px - edit.x
    const y = py - edit.y
    const u = x * Math.cos(angle) - y * Math.sin(angle)
    const v = x * Math.sin(angle) + y * Math.cos(angle)
    return Math.abs(u) <= (scale * size.width) / 2 + 1e-9 && Math.abs(v) <= (scale * size.height) / 2 + 1e-9
  })
}

describe("profile photo crop", () => {
  it("covers the crop at the start, without empty bands on a wide photo", () => {
    expect(photoScale(INITIAL_EDIT, wide) * wide.height).toBeCloseTo(1)
    expect(covers(INITIAL_EDIT, wide)).toBe(true)
  })

  it("never shows an empty corner, however it is moved, turned or zoomed", () => {
    for (const size of [wide, { width: 500, height: 2000 }, { width: 700, height: 700 }]) {
      for (const quarter of [0, 1, 2, 3]) {
        for (const tilt of [-45, -10, 0, 30]) {
          for (const zoom of [1, 1.7, 4]) {
            const turned = changeEdit(moveEdit(INITIAL_EDIT, 3, -3, size), { quarter, tilt, zoom }, size)
            expect(covers(turned, size)).toBe(true)
            expect(covers(moveEdit(turned, -9, 9, size), size)).toBe(true)
          }
        }
      }
    }
  })

  it("moves the photo with the finger, also when mirrored", () => {
    expect(moveEdit(INITIAL_EDIT, 0.2, 0, wide).x).toBeCloseTo(0.2)
    expect(moveEdit({ ...INITIAL_EDIT, mirror: true }, 0.2, 0, wide).x).toBeCloseTo(-0.2)
  })

  it("keeps the middle in place while zooming and stays within limits", () => {
    const moved = moveEdit(INITIAL_EDIT, 0.2, 0, wide)
    expect(changeEdit(moved, { zoom: 2 }, wide).x).toBeCloseTo(0.4)
    expect(changeEdit(INITIAL_EDIT, { zoom: 99 }, wide).zoom).toBe(MAX_ZOOM)
    expect(changeEdit(INITIAL_EDIT, { quarter: -1 }, wide).quarter).toBe(3)
  })

  it("brightens and removes colour", () => {
    const pixels = new Uint8ClampedArray([100, 50, 20, 255])
    applyTone(pixels, { brightness: 50, contrast: 0, colour: -100 })
    expect(pixels[0]).toBe(pixels[1])
    expect(pixels[1]).toBe(pixels[2])
    expect(pixels[3]).toBe(255)
  })
})
