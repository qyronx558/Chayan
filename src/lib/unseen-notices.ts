/** Dates are ISO strings from our API, so they sort as text. An empty `seenUntil` means nothing was opened yet. */
export function countUnseen(dates: string[], seenUntil: string): number {
  return dates.filter((date) => date > seenUntil).length
}
