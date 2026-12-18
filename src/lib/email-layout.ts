import { createHmac, timingSafeEqual } from "crypto"

/**
 * One look for every email ChayanJobs sends: a white card on a warm grey page,
 * the wordmark, one heading, short text and at most one button.
 *
 * Mail clients ignore most CSS, so everything is tables and inline styles, and
 * every email also has a plain-text part. Both help it land in the inbox rather
 * than in spam, and so does the unsubscribe link on regular emails.
 */

const INK = "#1c1917"
const TEXT = "#44403c"
const MUTED = "#78716c"
const BRICK = "#9b3426"
const LINE = "#e7e2d9"
const PAGE = "#f5f3ef"
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

/** A link inside the site, or a full https address. Anything else is dropped. */
export function absoluteUrl(href: string): string | null {
  if (/^\/(?![/\\])/.test(href)) return `${appUrl()}${href}`
  return /^https:\/\//i.test(href) ? href : null
}

export interface EmailItem {
  /** A short label above the title, such as "Result". */
  label?: string
  title: string
  detail?: string
  href?: string
}

export interface EmailContent {
  /** Shown by the inbox next to the subject. */
  preview: string
  heading: string
  /** Paragraphs of plain text. */
  body: string[]
  /** A code to type in, shown large. */
  code?: string
  items?: EmailItem[]
  button?: { label: string; href: string }
  /** Small print under the button, such as "If you did not ask for this…". */
  note?: string[]
  /** Why this person gets the email. Regular emails also carry an unsubscribe link. */
  reason: string
  unsubscribeUrl?: string
}

const p = (text: string, style = "") =>
  `<p style="margin:0 0 16px;font-family:${FONT};font-size:15px;line-height:24px;color:${TEXT};${style}">${escapeHtml(text)}</p>`

function buttonHtml(label: string, href: string): string {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">
  <tr>
    <td align="center" bgcolor="${BRICK}" style="border-radius:999px">
      <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:12px 26px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`
}

function itemsHtml(items: EmailItem[]): string {
  const rows = items.map((item, i) => {
    const url = item.href ? absoluteUrl(item.href) : null
    const title = url
      ? `<a href="${escapeHtml(url)}" target="_blank" style="color:${INK};text-decoration:none">${escapeHtml(item.title)}</a>`
      : escapeHtml(item.title)
    return `
  <tr>
    <td style="padding:14px 0;${i ? `border-top:1px solid ${LINE};` : ""}font-family:${FONT}">
      ${item.label ? `<div style="font-size:12px;line-height:18px;font-weight:600;color:${BRICK}">${escapeHtml(item.label)}</div>` : ""}
      <div style="font-size:15px;line-height:22px;font-weight:600;color:${INK}">${title}</div>
      ${item.detail ? `<div style="font-size:14px;line-height:20px;color:${MUTED};margin-top:2px">${escapeHtml(item.detail)}</div>` : ""}
    </td>
  </tr>`
  })
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px">${rows.join("")}</table>`
}

function codeHtml(code: string): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px">
  <tr>
    <td align="center" style="padding:16px;background:${PAGE};border-radius:12px;font-family:${FONT};font-size:30px;line-height:36px;font-weight:700;letter-spacing:8px;color:${INK}">${escapeHtml(code)}</td>
  </tr>
</table>`
}

export function renderEmail(content: EmailContent): { html: string; text: string } {
  const base = appUrl()
  const button = content.button ? { label: content.button.label, href: absoluteUrl(content.button.href) ?? base } : null

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(content.heading)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAGE}">${escapeHtml(content.preview)}${"&#8199;&#65279;&#847; ".repeat(30)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE}">
  <tr>
    <td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
        <tr>
          <td style="padding:0 4px 20px;font-family:${FONT};font-size:20px;line-height:24px;font-weight:700;letter-spacing:-0.3px">
            <a href="${base}" target="_blank" style="text-decoration:none"><span style="color:${INK}">Chayan</span><span style="color:${BRICK}">Jobs</span></a>
          </td>
        </tr>
        <tr>
          <td style="background:#ffffff;border:1px solid ${LINE};border-radius:16px;padding:32px 28px">
            <h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:30px;font-weight:700;color:${INK}">${escapeHtml(content.heading)}</h1>
            ${content.body.map((line) => p(line)).join("")}
            ${content.code ? codeHtml(content.code) : ""}
            ${content.items?.length ? itemsHtml(content.items) : ""}
            ${button ? buttonHtml(button.label, button.href) : ""}
            ${button ? p(`If the button does not work, copy this link into your browser: ${button.href}`, `font-size:13px;line-height:20px;color:${MUTED};word-break:break-all`) : ""}
            ${content.note?.map((line) => p(line, `font-size:13px;line-height:20px;color:${MUTED}`)).join("") ?? ""}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 4px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED}">
            ${escapeHtml(content.reason)}${content.unsubscribeUrl ? ` <a href="${escapeHtml(content.unsubscribeUrl)}" target="_blank" style="color:${MUTED};text-decoration:underline">Unsubscribe</a>` : ""}<br>
            ChayanJobs will never ask for your password, codes or payment by email.<br>
            © ${new Date().getFullYear()} ChayanJobs · India
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`

  const text = [
    content.heading,
    "",
    ...content.body.flatMap((line) => [line, ""]),
    ...(content.code ? [content.code, ""] : []),
    ...(content.items ?? []).flatMap((item) => {
      const url = item.href ? absoluteUrl(item.href) : null
      return [[item.label, item.title].filter(Boolean).join(": "), ...(item.detail ? [item.detail] : []), ...(url ? [url] : []), ""]
    }),
    ...(button ? [`${button.label}: ${button.href}`, ""] : []),
    ...(content.note ?? []).flatMap((line) => [line, ""]),
    "--",
    content.reason,
    ...(content.unsubscribeUrl ? [`Unsubscribe: ${content.unsubscribeUrl}`] : []),
    "ChayanJobs will never ask for your password, codes or payment by email.",
  ].join("\n")

  return { html, text }
}

/* ── Unsubscribe links ──────────────────────────────────────────────────
 * Signed with AUTH_SECRET, so a link only works for the address it was sent
 * to and nobody can unsubscribe someone else by guessing. */

function unsubscribeSignature(email: string): string {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error("AUTH_SECRET is not set")
  return createHmac("sha256", secret).update(`newsletter-unsubscribe:${email.toLowerCase()}`).digest("base64url")
}

export function unsubscribeParams(email: string): URLSearchParams {
  return new URLSearchParams({ e: Buffer.from(email).toString("base64url"), t: unsubscribeSignature(email) })
}

/** The address a link was made for, or null when it was changed. */
export function readUnsubscribeParams(params: URLSearchParams): string | null {
  const e = params.get("e")
  const t = params.get("t")
  if (!e || !t) return null
  const email = Buffer.from(e, "base64url").toString("utf8")
  const expected = Buffer.from(unsubscribeSignature(email))
  const given = Buffer.from(t)
  return expected.length === given.length && timingSafeEqual(expected, given) ? email : null
}

/** The page people land on from the link, and the address mail apps call for one-click unsubscribe. */
export function unsubscribeLinks(email: string): { page: string; oneClick: string } {
  const query = unsubscribeParams(email).toString()
  return { page: `${appUrl()}/unsubscribe?${query}`, oneClick: `${appUrl()}/api/newsletter/unsubscribe?${query}` }
}
