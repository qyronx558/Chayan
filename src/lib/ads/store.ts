import { unstable_cache } from "next/cache"
import { prisma } from "@/lib/prisma"
import { CACHE_TAGS, expireTag } from "@/lib/cache"
import { adsSettingsSchema } from "./schema"
import { DEFAULT_ADS_SETTINGS, type AdsSettings } from "./settings"

const ROW_ID = "default"
const TABLE_MISSING = "P2021"

export interface StoredAdsSettings {
  settings: AdsSettings
  updatedAt: string | null
}

async function findRow() {
  try {
    return await prisma.adsSettings.findUnique({ where: { id: ROW_ID } })
  } catch (error) {
    if ((error as { code?: string }).code === TABLE_MISSING) return null
    throw error
  }
}

const toSettings = (config: unknown): AdsSettings => (config ? adsSettingsSchema.parse(config) : DEFAULT_ADS_SETTINGS)

export async function readAdsSettings(): Promise<StoredAdsSettings> {
  const row = await findRow()
  return { settings: toSettings(row?.config), updatedAt: row?.updatedAt.toISOString() ?? null }
}

const getCachedConfig = unstable_cache(async () => (await findRow())?.config ?? null, ["ads-config"], {
  tags: [CACHE_TAGS.ads],
  revalidate: 86400,
})

/**
 * For visitors: the database is read again only after a save, or once a day. The cache
 * outlives a deploy, so positions added by a new release are filled in on every read.
 */
export async function getPublicAdsSettings(): Promise<AdsSettings> {
  return toSettings(await getCachedConfig())
}

export async function saveAdsSettings(settings: AdsSettings, userId: string): Promise<StoredAdsSettings> {
  const config = JSON.parse(JSON.stringify(settings))
  const row = await prisma.adsSettings.upsert({
    where: { id: ROW_ID },
    create: { id: ROW_ID, config, updatedById: userId },
    update: { config, updatedById: userId },
  })
  expireTag(CACHE_TAGS.ads)
  return { settings, updatedAt: row.updatedAt.toISOString() }
}
