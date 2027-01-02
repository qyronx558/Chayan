import { z } from "zod"
import { prisma } from "@/lib/prisma"

const ROW_ID = "default"
export const MAX_NEWS_PER_DAY = 20

export const newsSettingsSchema = z.object({
  enabled: z.boolean(),
  maxPerDay: z.number().int().min(1, "Choose at least 1 story a day").max(MAX_NEWS_PER_DAY, `Choose at most ${MAX_NEWS_PER_DAY} stories a day`),
})

export type NewsSettings = z.infer<typeof newsSettingsSchema>

const DEFAULT_SETTINGS: NewsSettings = { enabled: false, maxPerDay: 6 }

export async function readNewsSettings(): Promise<NewsSettings> {
  const row = await prisma.newsSettings.findUnique({ where: { id: ROW_ID }, select: { enabled: true, maxPerDay: true } })
  return row ?? DEFAULT_SETTINGS
}

export async function saveNewsSettings(settings: NewsSettings, userId: string): Promise<void> {
  await prisma.newsSettings.upsert({
    where: { id: ROW_ID },
    create: { id: ROW_ID, ...settings, updatedById: userId },
    update: { ...settings, updatedById: userId },
  })
}
