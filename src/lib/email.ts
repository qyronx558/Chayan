import { Resend } from "resend"
import { renderEmail, unsubscribeLinks, type EmailContent } from "@/lib/email-layout"

const resendApiKey = process.env.RESEND_API_KEY
const resend = resendApiKey ? new Resend(resendApiKey) : null
const fromEmail = process.env.RESEND_FROM_EMAIL || "noreply@chayanjobs.com"

type Sent = { success: boolean; id?: string; mocked?: boolean; error?: string }

interface Outgoing {
  to: string
  subject: string
  content: EmailContent
  /** Sender name shown in the inbox. */
  from?: string
  replyTo?: string
  /** Regular emails: lets mail apps offer their own unsubscribe button. */
  unsubscribe?: { page: string; oneClick: string }
  idempotencyKey?: string
}

async function send(mail: Outgoing): Promise<Sent> {
  const { html, text } = renderEmail(mail.content)
  if (!resend) {
    console.log(`[Email Mock] "${mail.subject}" to ${mail.to}\n${text}`)
    return { success: true, mocked: true }
  }
  const { data, error } = await resend.emails.send(
    {
      from: `${mail.from ?? "ChayanJobs"} <${fromEmail}>`,
      to: mail.to,
      subject: mail.subject,
      html,
      text,
      replyTo: mail.replyTo,
      headers: mail.unsubscribe
        ? { "List-Unsubscribe": `<${mail.unsubscribe.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
        : undefined,
    },
    mail.idempotencyKey ? { idempotencyKey: mail.idempotencyKey } : undefined
  )
  if (error) {
    console.error(`Failed to send "${mail.subject}":`, error.name)
    return { success: false, error: error.message }
  }
  return { success: true, id: data?.id }
}

const today = () => new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

export async function sendPasswordResetEmail(email: string, token: string) {
  return send({
    to: email,
    subject: "Reset your ChayanJobs password",
    content: {
      preview: "Use this link within 1 hour to choose a new password.",
      heading: "Reset your password",
      body: ["We got a request to reset the password for your ChayanJobs account. Choose a new one with the button below. The link works once and expires in 1 hour."],
      button: { label: "Choose a new password", href: `/reset-password?token=${encodeURIComponent(token)}` },
      note: ["If you did not ask for this, you can ignore this email. Your password stays the same."],
      reason: `This email was sent to ${email} because someone asked to reset the password.`,
    },
  })
}

export async function sendNewsletterWelcome(email: string) {
  return send({
    to: email,
    subject: "You're subscribed to ChayanJobs alerts",
    unsubscribe: unsubscribeLinks(email),
    content: {
      preview: "New jobs, results and admit cards, a few times a week.",
      heading: "You're subscribed",
      body: [
        "Thanks for signing up. A few times a week we will send you a short list of new jobs, results, admit cards and answer keys, taken from official notices.",
        "No more than one email a day, and you can stop at any time.",
      ],
      button: { label: "See what's new", href: "/" },
      reason: `You get this email because ${email} subscribed on chayanjobs.com.`,
      unsubscribeUrl: unsubscribeLinks(email).page,
    },
  })
}

export interface NewsletterDigestItem {
  type: string
  title: string
  detail: string
  href: string
}

export async function sendNewsletterDigest(email: string, items: NewsletterDigestItem[]) {
  const links = unsubscribeLinks(email)
  const title = items[0]?.title ?? "New updates"
  const first = title.length > 60 ? `${title.slice(0, 57).trimEnd()}…` : title
  return send({
    to: email,
    subject: items.length === 1 ? first : `${first} and ${plural(items.length - 1, "more update")}`,
    unsubscribe: links,
    content: {
      preview: `${plural(items.length, "new update")} for ${today()}.`,
      heading: `${plural(items.length, "new update")} for you`,
      body: [`Here is what was published since our last email, ${today()}.`],
      items: items.map((item) => ({ label: item.type, title: item.title, detail: item.detail, href: item.href })),
      button: { label: "See all updates", href: "/notifications" },
      reason: `You get this email because ${email} subscribed to ChayanJobs alerts.`,
      unsubscribeUrl: links.page,
    },
  })
}

export interface ApplicationReminderItem {
  type: string
  title: string
  detail: string
  date: string
  href: string
}

export async function sendApplicationReminderEmail(email: string, name: string, reminders: ApplicationReminderItem[]) {
  const first = name.trim().split(/\s+/)[0]
  return send({
    to: email,
    subject: reminders.length === 1 ? `Deadline coming up: ${reminders[0].title}` : `${plural(reminders.length, "deadline")} coming up`,
    content: {
      preview: "Dates for the jobs you are tracking.",
      heading: reminders.length === 1 ? "A deadline is coming up" : `${plural(reminders.length, "deadline")} coming up`,
      body: [`${first ? `Hi ${first}, here` : "Here"} ${reminders.length === 1 ? "is a date" : "are the dates"} for jobs you are tracking on ChayanJobs.`],
      items: reminders.map((r) => ({ label: [r.type, r.date].filter(Boolean).join(" · "), title: r.title, detail: r.detail, href: r.href })),
      button: { label: "Open my applications", href: "/applications" },
      reason: `You get this email because ${email} tracks applications on ChayanJobs. Change this in your profile under Notifications.`,
    },
  })
}

/**
 * Company-ownership OTP. A code only, never a sign-in link, with the expiry
 * and a warning not to share it.
 */
export async function sendCompanyVerificationOtp(email: string, otp: string, companyName: string) {
  const company = companyName.replace(/[<>&"]/g, "").slice(0, 120)
  return send({
    to: email,
    from: "ChayanJobs Verify",
    subject: `${otp} is your ChayanJobs employer code`,
    content: {
      preview: `Confirm that you own this inbox for ${company}.`,
      heading: "Your employer code",
      body: [`You asked for employer access for ${company}. Enter this code in ChayanJobs to confirm that you own this inbox.`],
      code: otp,
      note: [
        "The code works once and expires in 10 minutes. After 5 wrong tries you need a new one.",
        "Never share this code. Only type it on chayanjobs.com. If you did not ask for it, ignore this email.",
      ],
      reason: `This email was sent to ${email} because someone asked to verify it as an employer address.`,
    },
  })
}

export type ContactEmailOptions = {
  to?: string
  topicLabel?: string
  reference?: string
}

export async function sendContactEmail(
  name: string,
  email: string,
  subject: string,
  message: string,
  options: ContactEmailOptions = {}
) {
  if (!resend) return { success: false, error: "Contact email delivery is not configured" }
  return send({
    to: options.to || "contact@chayanjobs.com",
    from: "ChayanJobs Contact",
    replyTo: email,
    subject: options.reference ? `[${options.reference}] ${subject}` : `[ChayanJobs Contact] ${subject}`,
    idempotencyKey: options.reference ? `contact-team/${options.reference}` : undefined,
    content: {
      preview: message.slice(0, 120),
      heading: options.topicLabel ? `New ${options.topicLabel} message` : "New contact message",
      body: [],
      items: [
        { label: "From", title: `${name} <${email}>` },
        { label: "Subject", title: subject },
        ...(options.reference ? [{ label: "Reference", title: options.reference }] : []),
      ],
      note: [message, "Reply to this email to answer them."],
      reason: "Sent from the contact page on chayanjobs.com.",
    },
  })
}

export async function sendContactAutoReply(
  to: string,
  name: string,
  reference: string,
  topicLabel: string,
  replyTime: string
) {
  if (!resend) return { success: false, error: "Contact email delivery is not configured" }
  const first = name.trim().split(/\s+/)[0] || "there"
  return send({
    to,
    from: "ChayanJobs Support",
    subject: `We received your message [${reference}]`,
    idempotencyKey: `contact-reply/${reference}`,
    content: {
      preview: `Your reference is ${reference}.`,
      heading: `Thanks, ${first}. We got your message`,
      body: [
        `Your ${topicLabel.toLowerCase()} request is with the right team. Your reference is ${reference}. Please include it if you write again.`,
        `We usually reply ${replyTime} on working days (Monday to Saturday, IST).`,
      ],
      reason: `This email was sent to ${to} because you wrote to us on chayanjobs.com. Replies to this address are not read.`,
    },
  })
}

/** Confirms a person owns the address on their profile. */
export async function sendEmailVerification(email: string, token: string) {
  return send({
    to: email,
    subject: "Confirm your email for ChayanJobs",
    content: {
      preview: "One click to confirm this is your address.",
      heading: "Confirm your email",
      body: ["Confirm this address so we can send you alerts and help you get back into your account."],
      button: { label: "Confirm email", href: `/profile?emailVerify=${encodeURIComponent(token)}` },
      note: ["The link expires in 1 hour. If you did not ask for this, ignore this email."],
      reason: `This email was sent to ${email} from your ChayanJobs profile.`,
    },
  })
}

/** Sent to the new address when someone changes the email on their account. */
export async function sendEmailChangeConfirmation(newEmail: string, token: string) {
  return send({
    to: newEmail,
    subject: "Confirm your new email for ChayanJobs",
    content: {
      preview: "Confirm to start using this address to sign in.",
      heading: "Confirm your new email",
      body: [`Confirm that you want to use ${newEmail} for your ChayanJobs account. Until you do, your old address keeps working.`],
      button: { label: "Confirm new email", href: `/profile?emailConfirm=${encodeURIComponent(token)}` },
      note: ["The link expires in 1 hour. If you did not ask for this, ignore this email and nothing changes."],
      reason: `This email was sent to ${newEmail} because it was added to a ChayanJobs account.`,
    },
  })
}

export async function sendApplicationReminderSms(phone: string, message: string) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const fromNumber = process.env.TWILIO_FROM_NUMBER

  if (!accountSid || !authToken || !fromNumber) {
    console.log(`[SMS Mock] To ${phone}: ${message}`)
    return { success: true, mocked: true }
  }

  try {
    const auth = btoa(`${accountSid}:${authToken}`)
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: phone, From: fromNumber, Body: message }).toString(),
      }
    )
    if (!res.ok) {
      console.error("SMS send failed:", res.status, await res.text())
      return { success: false }
    }
    return { success: true }
  } catch (error) {
    console.error("SMS send error:", error)
    return { success: false }
  }
}
