/** Small, lossless changes to a finished JPEG: print density and file size. */

const COMMENT_MARKER = 0xfe
const MAX_COMMENT_BYTES = 65_533
const COMMENT_HEADER_BYTES = 4
const START_BYTES = 2
const JFIF_UNITS_AT = 13

const isJfif = (bytes: Uint8Array) => bytes[2] === 0xff && bytes[3] === 0xe0 && bytes[6] === 0x4a && bytes[7] === 0x46

/** Some forms check dots per inch, which a browser always writes as 72 or none. */
export function setDensity(bytes: Uint8Array<ArrayBuffer>, dpi: number): Uint8Array<ArrayBuffer> {
  if (!isJfif(bytes)) return bytes
  const copy = bytes.slice()
  copy.set([1, dpi >> 8, dpi & 0xff, dpi >> 8, dpi & 0xff], JFIF_UNITS_AT)
  return copy
}

function commentBlock(size: number): Uint8Array {
  const block = new Uint8Array(size).fill(0x20)
  const length = size - 2
  block.set([0xff, COMMENT_MARKER, length >> 8, length & 0xff])
  return block
}

/** Fills up to `target` bytes with comments, which no viewer shows. The picture is untouched. */
export function padTo(bytes: Uint8Array<ArrayBuffer>, target: number): Uint8Array<ArrayBuffer> {
  let missing = target - bytes.length
  if (missing <= 0) return bytes
  const blocks: Uint8Array[] = []
  while (missing > 0) {
    const size = Math.max(COMMENT_HEADER_BYTES, Math.min(missing, MAX_COMMENT_BYTES))
    blocks.push(commentBlock(size))
    missing -= size
  }
  const padded = new Uint8Array(bytes.length + blocks.reduce((sum, block) => sum + block.length, 0))
  const segmentStart = isJfif(bytes) ? START_BYTES + 2 + ((bytes[4] << 8) | bytes[5]) : START_BYTES
  padded.set(bytes.subarray(0, segmentStart))
  let at = segmentStart
  for (const block of blocks) {
    padded.set(block, at)
    at += block.length
  }
  padded.set(bytes.subarray(segmentStart), at)
  return padded
}
