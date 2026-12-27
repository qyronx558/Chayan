const MAX_SHARE = 0.2
const MAX_PER_RUN = 100
/** Below this many removals a share says nothing: 1 of 3 checked posts is not an emergency. */
const ALWAYS_ALLOWED = 5

/** Stops a run that wants to remove suspiciously many posts. */
export class RemovalBrake {
  private removed = 0

  constructor(private readonly checked: number) {}

  get limit(): number {
    return Math.min(MAX_PER_RUN, Math.max(ALWAYS_ALLOWED, Math.floor(this.checked * MAX_SHARE)))
  }

  /** Counts one removal, or answers false when the run must stop removing. */
  allow(): boolean {
    if (this.removed >= this.limit) return false
    this.removed++
    return true
  }
}
