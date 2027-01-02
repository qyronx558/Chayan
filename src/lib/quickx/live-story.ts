import type { Prisma } from "@prisma/client"

/** What every reader may see. */
export const LIVE_STORY = { published: true, moderation: "APPROVED" } as const satisfies Prisma.BlogPostWhereInput
