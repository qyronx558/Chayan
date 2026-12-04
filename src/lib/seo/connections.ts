import { accessToken } from "./gsc"
import { cred, type CredentialGroup } from "./credentials"

/**
 * "Test" buttons in Admin → SEO → Settings → Connections. Each check is one cheap call
 * (list endpoints where the provider has one) and explains what to fix in plain words.
 */

export interface ConnectionTest {
  ok: boolean
  message: string
  /** Search Console properties the service account can read (for the property picker). */
  sites?: { siteUrl: string; permissionLevel: string }[]
  /** Chats that recently messaged the Telegram bot (for the chat picker). */
  chats?: { id: string; title: string }[]
}

const T = 20_000

async function errorText(res: Response): Promise<string> {
  const t = await res.text().catch(() => "")
  try {
    const j = JSON.parse(t) as { error?: { message?: string } | string; description?: string }
    return (typeof j.error === "string" ? j.error : j.error?.message) || j.description || t.slice(0, 200)
  } catch {
    return t.slice(0, 200)
  }
}

export async function testConnection(group: CredentialGroup, fetchFn: typeof fetch = fetch): Promise<ConnectionTest> {
  try {
    switch (group) {
      case "gsc": {
        if (!cred("GSC_CLIENT_EMAIL") || !cred("GSC_PRIVATE_KEY")) return { ok: false, message: "Paste the service-account JSON key first." }
        const token = await accessToken(fetchFn)
        const res = await fetchFn("https://www.googleapis.com/webmasters/v3/sites", { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(T) })
        if (!res.ok) {
          const msg = await errorText(res)
          return { ok: false, message: /has not been used|disabled/i.test(msg) ? "Enable the “Google Search Console API” in your Google Cloud project, wait a minute and test again." : msg }
        }
        const sites = (((await res.json()) as { siteEntry?: { siteUrl: string; permissionLevel: string }[] }).siteEntry ?? []).filter((s) => s.permissionLevel !== "siteUnverifiedUser")
        if (!sites.length) return { ok: false, sites, message: `Connected, but no property is shared with ${cred("GSC_CLIENT_EMAIL")}. In Search Console → Settings → Users and permissions → Add user, add that email (Full or Restricted), then test again.` }
        const site = cred("GSC_SITE_URL")
        if (!site) return { ok: false, sites, message: "Connected. Pick your property below and save." }
        if (!sites.some((s) => s.siteUrl === site)) return { ok: false, sites, message: `The service account cannot read ${site}. Pick one of the properties below.` }
        return { ok: true, sites, message: `Connected to ${site}.` }
      }
      case "gemini": {
        const key = cred("GEMINI_API_KEY")
        if (!key) return { ok: false, message: "No key saved." }
        const res = await fetchFn("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(T) })
        return res.ok ? { ok: true, message: "Key works." } : { ok: false, message: await errorText(res) }
      }
      case "perplexity": {
        const key = cred("PERPLEXITY_API_KEY")
        if (!key) return { ok: false, message: "No key saved." }
        const res = await fetchFn("https://api.perplexity.ai/chat/completions", {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({ model: process.env.PERPLEXITY_MODEL || "sonar", messages: [{ role: "user", content: "ping" }], max_tokens: 1 }),
          signal: AbortSignal.timeout(T),
        })
        return res.ok ? { ok: true, message: "Key works." } : { ok: false, message: await errorText(res) }
      }
      case "openai": {
        const key = cred("OPENAI_API_KEY")
        if (!key) return { ok: false, message: "No key saved." }
        const res = await fetchFn("https://api.openai.com/v1/models", { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(T) })
        return res.ok ? { ok: true, message: "Key works." } : { ok: false, message: await errorText(res) }
      }
      case "telegram": {
        const token = cred("TELEGRAM_BOT_TOKEN")
        if (!token) return { ok: false, message: "No bot token saved." }
        const base = `https://api.telegram.org/bot${token}`
        const me = await fetchFn(`${base}/getMe`, { signal: AbortSignal.timeout(T) })
        if (!me.ok) return { ok: false, message: "Bot token is wrong. Copy it again from @BotFather." }
        const chat = cred("TELEGRAM_CHAT_ID")
        if (chat) {
          const res = await fetchFn(`${base}/sendMessage`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ chat_id: chat, text: "SEO panel connected. Weekly reports will arrive here." }),
            signal: AbortSignal.timeout(T),
          })
          return res.ok ? { ok: true, message: "Test message sent. Check Telegram." } : { ok: false, message: `Could not post to chat ${chat}: ${await errorText(res)}` }
        }
        const upd = await fetchFn(`${base}/getUpdates?limit=50`, { signal: AbortSignal.timeout(T) })
        const list = ((await upd.json().catch(() => ({}))) as { result?: { message?: { chat: ChatLike }; channel_post?: { chat: ChatLike }; my_chat_member?: { chat: ChatLike } }[] }).result ?? []
        const chats = new Map<string, string>()
        for (const u of list) {
          const c = u.message?.chat ?? u.channel_post?.chat ?? u.my_chat_member?.chat
          if (c) chats.set(String(c.id), c.title || [c.first_name, c.username && `@${c.username}`].filter(Boolean).join(" ") || String(c.id))
        }
        const found = [...chats.entries()].map(([id, title]) => ({ id, title }))
        return {
          ok: false,
          chats: found,
          message: found.length ? "Bot works. Pick the chat for reports below." : "Bot works. Send any message to the bot (or add it to your channel and post there), then press Test again to pick the chat.",
        }
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/DECODER|PEM|asn1|key/i.test(msg) && group === "gsc") return { ok: false, message: "The private key in the JSON could not be read. Paste the whole downloaded JSON file again." }
    return { ok: false, message: msg }
  }
}

interface ChatLike {
  id: number | string
  title?: string
  first_name?: string
  username?: string
}
