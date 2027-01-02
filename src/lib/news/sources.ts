import { z } from "zod"

export const newsSourceSchema = z.object({
  name: z.string(),
  url: z.url({ protocol: /^https?$/ }),
  isOfficial: z.boolean(),
})

export type NewsSource = z.infer<typeof newsSourceSchema>

export function parseNewsSources(stored: unknown): NewsSource[] {
  const sources = z.array(newsSourceSchema).safeParse(stored)
  return sources.success ? sources.data : []
}
