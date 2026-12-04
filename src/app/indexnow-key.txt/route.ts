import { getSeoSettingsSafe } from "@/lib/seo/settings"

/** IndexNow key file (keyLocation in every ping). 404 until IndexNow is switched on in Admin → SEO → Settings. */
export const revalidate = 86400

export async function GET() {
  const s = await getSeoSettingsSafe()
  if (!s.indexNowEnabled || !s.indexNowKey) return new Response("Not found", { status: 404 })
  return new Response(s.indexNowKey, { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
