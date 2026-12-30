/** Where a rule was read, and until when the reading can be trusted. */
export interface RuleSource {
  label: string
  url: string
  /** Day we read the rule in this source, YYYY-MM-DD. */
  checkedOn: string
  /** From this day the figure must be read again, YYYY-MM-DD. */
  reviewBy: string
}

export function needsReview(source: RuleSource, today: string): boolean {
  return today >= source.reviewBy
}
