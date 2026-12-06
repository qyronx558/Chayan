/**
 * Word-level diff (LCS) used by the review UI and the "meaningful change" check.
 * Pure and dependency-free; shared by server and client.
 */

export type DiffOp = { op: "eq" | "add" | "del"; text: string }

const MAX_CELLS = 4_000_000

/** Words and the whitespace after them stay together, so joining the parts restores the text. */
export function tokenize(s: string): string[] {
  return s.match(/\S+\s*|\s+/g) ?? []
}

function lcsDiff(a: string[], b: string[]): DiffOp[] {
  const n = a.length
  const m = b.length
  const w = m + 1
  const dp = new Uint32Array((n + 1) * w)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[i].trim() === b[j].trim() ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1])
    }
  }
  const out: DiffOp[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i].trim() === b[j].trim()) {
      out.push({ op: "eq", text: b[j] })
      i++
      j++
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) out.push({ op: "del", text: a[i++] })
    else out.push({ op: "add", text: b[j++] })
  }
  while (i < n) out.push({ op: "del", text: a[i++] })
  while (j < m) out.push({ op: "add", text: b[j++] })
  return out
}

function merge(ops: DiffOp[]): DiffOp[] {
  const out: DiffOp[] = []
  for (const o of ops) {
    const last = out[out.length - 1]
    if (last && last.op === o.op) last.text += o.text
    else out.push({ ...o })
  }
  return out
}

export function diffWords(before: string, after: string): DiffOp[] {
  if (before === after) return before ? [{ op: "eq", text: before }] : []
  let a = tokenize(before)
  let b = tokenize(after)
  // Common prefix / suffix first: most edits are local.
  let pre = 0
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++
  let suf = 0
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++
  const head: DiffOp[] = pre ? [{ op: "eq", text: b.slice(0, pre).join("") }] : []
  const tail: DiffOp[] = suf ? [{ op: "eq", text: b.slice(b.length - suf).join("") }] : []
  a = a.slice(pre, a.length - suf)
  b = b.slice(pre, b.length - suf)
  let mid: DiffOp[]
  if ((a.length + 1) * (b.length + 1) > MAX_CELLS) {
    // Too big for a word diff: show it as a replacement block.
    mid = [
      ...(a.length ? [{ op: "del" as const, text: a.join("") }] : []),
      ...(b.length ? [{ op: "add" as const, text: b.join("") }] : []),
    ]
  } else mid = lcsDiff(a, b)
  return merge([...head, ...mid, ...tail])
}

/** Share of words that changed (0 = identical, 1 = completely different). */
export function changeRatio(before: string, after: string): number {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length
  let changed = 0
  for (const o of diffWords(before, after)) if (o.op !== "eq") changed += words(o.text)
  const total = words(before) + words(after)
  return total ? Math.min(1, changed / total) : 0
}
