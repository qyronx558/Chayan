import { isProduction } from "@/lib/app-env"

/**
 * Live site only, so test visits never count as ad views. Setting the variable to
 * "false" is the emergency off switch; day to day, use Admin → Ads manager.
 */
export const ADSTERRA_ENABLED = isProduction() && process.env.NEXT_PUBLIC_ADSTERRA_ENABLED !== "false"
