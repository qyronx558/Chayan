import { z } from "zod"
import { AD_KEY, AD_SCRIPT_URL } from "./parse-code"
import { completePlacements, nativeConflicts, OFF, type AdsSettings } from "./settings"

const unitBase = {
  id: z.string().regex(/^[\w-]{1,40}$/).refine((id) => id !== OFF),
  name: z.string().trim().min(1, "Give every ad a name").max(60, "Keep ad names under 60 characters"),
  key: z.string().regex(AD_KEY),
  src: z.string().max(200).regex(AD_SCRIPT_URL),
}

const unitSchema = z.discriminatedUnion("type", [
  z.object({ ...unitBase, type: z.literal("banner"), width: z.number().int().min(50).max(1000), height: z.number().int().min(20).max(1200) }),
  z.object({ ...unitBase, type: z.literal("native") }),
])

const placementSchema = z.object({ wide: z.string(), laptop: z.string(), phone: z.string() }).partial()

export const adsSettingsSchema = z
  .object({
    enabled: z.boolean(),
    socialBar: z.boolean(),
    listFrequency: z.enum(["fewer", "normal", "more"]),
    units: z
      .array(unitSchema)
      .max(40, "You can keep up to 40 ads")
      .refine((units) => new Set(units.map((unit) => unit.id)).size === units.length, "Two ads have the same id"),
    placements: z.record(z.string(), z.record(z.string(), placementSchema)),
  })
  .transform((value): AdsSettings => ({ ...value, placements: completePlacements(value.placements, value.units) }))
  .refine((settings) => nativeConflicts(settings).length === 0, "A native ad can show only once per page. Choose a different ad for one of the positions.")
