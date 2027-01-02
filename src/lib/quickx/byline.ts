import { QUICKX } from "./brand"

const TEAM_NAME = /\bteam$/i

export interface Byline {
  name: string
  type: "Person" | "Organization"
}

/** Posts without a named writer are stored under a team name. They are credited to the publication. */
export function bylineOf(author: string | null): Byline {
  const name = author?.trim() ?? ""
  if (!name || TEAM_NAME.test(name)) return { name: `${QUICKX.name} Team`, type: "Organization" }
  return { name, type: "Person" }
}
