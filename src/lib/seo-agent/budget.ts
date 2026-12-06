import type { Usage } from "./types"

/**
 * Cost control. Prices are rupees per million tokens, so micro-rupees = tokens × price.
 * The runner reads the month's spend once at start-up, then this object decides,
 * before every LLM call, whether the call still fits (no DB round trips mid-run).
 */

export interface Prices {
  priceInPerMInr: number
  priceOutPerMInr: number
}

export function costMicros(u: Pick<Usage, "tokensIn" | "tokensOut">, p: Prices): number {
  return Math.round(u.tokensIn * p.priceInPerMInr + u.tokensOut * p.priceOutPerMInr)
}

export const microsToInr = (m: number) => m / 1_000_000

export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/** Rough token estimate for a prompt (4 chars ≈ 1 token), used for the pre-call budget check. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4)

export class Budget {
  readonly usage: Usage = { tokensIn: 0, tokensOut: 0, calls: 0 }
  stopped: string | null = null

  constructor(
    private readonly prices: Prices,
    private readonly limits: { monthlyBudgetInr: number; maxLlmCallsPerRun: number },
    /** Already spent this month before this run, in micro-rupees. */
    private readonly spentBeforeMicros: number
  ) {}

  get spentMicros(): number {
    return costMicros(this.usage, this.prices)
  }

  get monthSpentMicros(): number {
    return this.spentBeforeMicros + this.spentMicros
  }

  get remainingMicros(): number {
    return Math.max(0, this.limits.monthlyBudgetInr * 1_000_000 - this.monthSpentMicros)
  }

  /** May one more call of about this size be made? Records why not. */
  allow(estimateIn: number, estimateOut = 1200): boolean {
    if (this.stopped) return false
    if (this.usage.calls >= this.limits.maxLlmCallsPerRun) {
      this.stopped = `LLM call cap reached (${this.limits.maxLlmCallsPerRun} per run)`
      return false
    }
    const next = costMicros({ tokensIn: estimateIn, tokensOut: estimateOut }, this.prices)
    if (next > this.remainingMicros) {
      this.stopped = `Monthly budget reached (₹${this.limits.monthlyBudgetInr})`
      return false
    }
    return true
  }

  record(u: Usage) {
    this.usage.tokensIn += u.tokensIn
    this.usage.tokensOut += u.tokensOut
    this.usage.calls += u.calls
  }
}
