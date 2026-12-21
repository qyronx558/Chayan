import { z } from "zod"
import { SEO_ENTITY_TYPES } from "@/lib/seo/types"
import { recordId } from "../operation"

const BATCH_LIMIT = 50

export const entityType = z.enum(SEO_ENTITY_TYPES)
export const pageRef = { entityType, entityId: recordId }
export const pageItems = z.array(z.strictObject(pageRef)).min(1).max(BATCH_LIMIT)
export const batchIds = z.array(recordId).min(1).max(BATCH_LIMIT)
