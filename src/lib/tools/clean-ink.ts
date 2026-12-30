/** Paper shading is measured in squares of this many pixels. */
const CELL = 24
const PAPER_SHARE = 0.8
/** Anything at least this bright next to its paper becomes white. */
const PAPER_LEVEL = 0.82
const INK_LEVEL = 0.35

const luminance = (pixels: Uint8ClampedArray, at: number) => 0.2126 * pixels[at] + 0.7152 * pixels[at + 1] + 0.0722 * pixels[at + 2]

/** Brightness of the paper in each square, so a shadow over half the page is not taken for ink. */
function paperLevels(pixels: Uint8ClampedArray, width: number, height: number) {
  const columns = Math.ceil(width / CELL)
  const rows = Math.ceil(height / CELL)
  const levels = new Float32Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const values: number[] = []
      for (let y = row * CELL; y < Math.min(height, (row + 1) * CELL); y++) {
        for (let x = column * CELL; x < Math.min(width, (column + 1) * CELL); x++) values.push(luminance(pixels, (y * width + x) * 4))
      }
      values.sort((a, b) => a - b)
      levels[row * columns + column] = Math.max(1, values[Math.floor((values.length - 1) * PAPER_SHARE)])
    }
  }
  return { levels, columns, rows }
}

/** Turns a photo of ink on paper into dark ink on pure white, in place. */
export function cleanInk(pixels: Uint8ClampedArray, width: number, height: number): void {
  const { levels, columns, rows } = paperLevels(pixels, width, height)
  const levelAt = (column: number, row: number) => levels[Math.min(rows - 1, Math.max(0, row)) * columns + Math.min(columns - 1, Math.max(0, column))]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [gridX, gridY] = [x / CELL - 0.5, y / CELL - 0.5]
      const [left, top] = [Math.floor(gridX), Math.floor(gridY)]
      const [shareX, shareY] = [gridX - left, gridY - top]
      const above = levelAt(left, top) * (1 - shareX) + levelAt(left + 1, top) * shareX
      const below = levelAt(left, top + 1) * (1 - shareX) + levelAt(left + 1, top + 1) * shareX
      const at = (y * width + x) * 4
      const brightness = luminance(pixels, at) / (above * (1 - shareY) + below * shareY)
      const ink = Math.min(1, Math.max(0, (brightness - INK_LEVEL) / (PAPER_LEVEL - INK_LEVEL)))
      pixels[at] = pixels[at + 1] = pixels[at + 2] = ink * 255
    }
  }
}
