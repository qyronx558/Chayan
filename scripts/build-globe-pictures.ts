/**
 * Writes the globe's pictures to public/globe from one NASA Blue Marble image
 * (public domain, https://visibleearth.nasa.gov/images/73909):
 * two Earth maps for 3D, and the still picture shown before 3D starts.
 *
 *   npx tsx scripts/build-globe-pictures.ts <world.topo.bathy.200412.3x5400x2700.jpg>
 *
 * Browsers keep these files for a year, so give a changed picture a new name.
 */
import sharp from "sharp"
import { FIELD_OF_VIEW, toVector, WORLD_VIEW, type Vector } from "../src/lib/job-map/view"

const STILL_SIZE = 720
const SAMPLES = 2

async function writeStill(source: string) {
  const { data, info } = await sharp(source).resize(2700, 1350).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const size = STILL_SIZE * SAMPLES
  const out = Buffer.alloc(size * size * 4)
  const { lat, lon, distance } = WORLD_VIEW
  const camera = toVector(lat, lon).map((v) => v * distance) as Vector
  const forward = toVector(lat, lon).map((v) => -v)
  const right = toVector(0, lon + 90)
  const up = toVector(lat + 90, lon)
  const reach = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = ((x + 0.5) / size) * 2 - 1
      const v = 1 - ((y + 0.5) / size) * 2
      const ray = forward.map((f, i) => f + right[i] * h * reach + up[i] * v * reach)
      const a = ray.reduce((sum, r) => sum + r * r, 0)
      const b = ray.reduce((sum, r, i) => sum + r * camera[i], 0)
      const inside = b * b - a * (distance * distance - 1)
      if (inside < 0) continue
      const t = (-b - Math.sqrt(inside)) / a
      const [px, py, pz] = camera.map((c, i) => c + ray[i] * t)
      const column = Math.floor(((Math.atan2(-pz, px) / Math.PI + 1) / 2) * info.width) % info.width
      const row = Math.min(info.height - 1, Math.floor((0.5 - Math.asin(py) / Math.PI) * info.height))
      const from = (row * info.width + column) * info.channels
      const to = (y * size + x) * 4
      data.copy(out, to, from, from + 3)
      out[to + 3] = 255
    }
  }
  await sharp(out, { raw: { width: size, height: size, channels: 4 } })
    .resize(STILL_SIZE, STILL_SIZE)
    .modulate({ brightness: 1.25 })
    .webp({ quality: 68, alphaQuality: 80 })
    .toFile("public/globe/still-v1.webp")
}

async function main(source: string) {
  const earth = (width: number, quality: number, name: string) =>
    sharp(source).resize(width, width / 2).modulate({ brightness: 1.25 }).webp({ quality, effort: 6 }).toFile(`public/globe/${name}`)
  await Promise.all([earth(2048, 60, "earth-2k-v1.webp"), earth(4096, 58, "earth-4k-v1.webp"), writeStill(source)])
}

const [source] = process.argv.slice(2)
if (!source) throw new Error("Usage: build-globe-pictures.ts <blue-marble.jpg>")
void main(source)
