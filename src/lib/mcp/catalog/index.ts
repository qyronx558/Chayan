import type { Operation } from "../operation"
import { automationOperations } from "./automation"
import { insightOperations } from "./insights"
import { postOperations } from "./posts"
import { seoOperations } from "./seo"
import { seoAutopilotOperations } from "./seo-autopilot"
import { siteOperations } from "./site"

/**
 * Everything Claude can do. Users, applications, comments, reports, payouts, coins, logs,
 * API keys, exports and uploads are left out on purpose: what is not here cannot be reached.
 */
export const OPERATIONS: readonly Operation[] = [
  ...insightOperations,
  ...postOperations,
  ...siteOperations,
  ...automationOperations,
  ...seoOperations,
  ...seoAutopilotOperations,
]

const byName = new Map(OPERATIONS.map((operation) => [operation.name, operation]))

export const findOperation = (name: string) => byName.get(name)

export const areaOf = (operation: Operation) => operation.name.split(".")[0]

export const AREAS: readonly string[] = [...new Set(OPERATIONS.map(areaOf))]
