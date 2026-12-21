import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { AuthLayout, AuthLink } from "@/components/auth/AuthComponents"
import { ConsentForm } from "@/components/connect/ConsentForm"
import { auth } from "@/lib/auth"
import { isConnectorEnabled } from "@/lib/mcp/config"
import { consentPath, readAuthorizeRequest } from "@/lib/mcp/oauth/authorize-request"
import { clientNameFor } from "@/lib/mcp/oauth/clients"
import { connectEligibility } from "@/lib/mcp/oauth/consent"
import { allowClaude, refuseClaude } from "./actions"

export const metadata: Metadata = { title: "Connect Claude", robots: { index: false, follow: false } }

const ALLOWED = [
  "Read, add, edit, publish and delete posts",
  "Manage categories, locations, the homepage slider, notifications and ads",
  "Run the content bot, job feeds and SEO tools",
]

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function ConnectClaudePage({ searchParams }: PageProps) {
  if (!isConnectorEnabled()) notFound()
  const request = await readAuthorizeRequest(await searchParams)
  if (!request) return <Refusal title="This link does not work" help="Start again from Claude: open its connector settings and choose Connect." />

  const session = await auth()
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(consentPath(request))}`)
  const eligibility = await connectEligibility(session.user.id)
  if (eligibility === "not-super-admin") return <Refusal title="Only super admins can connect Claude" help="Sign in with a super admin account, then start again from Claude." />
  if (eligibility === "needs-two-factor") return <TwoFactorNeeded />

  return (
    <AuthLayout title="Connect Claude to ChayanJobs?" subtitle={`${clientNameFor(request.redirect_uri)} will act as ${session.user.email} for up to 90 days.`}>
      <p className="text-sm font-semibold text-foreground">Claude will be able to:</p>
      <ul className="mb-4 mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground">
        {ALLOWED.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
        It cannot see users, applications, payments, logs or API keys. Allow this only if you just started it from Claude yourself.
      </p>
      <ConsentForm allow={allowClaude.bind(null, request)} refuse={refuseClaude.bind(null, request)} />
    </AuthLayout>
  )
}

function Refusal({ title, help }: { title: string; help: string }) {
  return (
    <AuthLayout title={title} subtitle={help} footer={<AuthLink href="/">Go to the homepage</AuthLink>}>
      {null}
    </AuthLayout>
  )
}

function TwoFactorNeeded() {
  return (
    <AuthLayout
      title="Turn on two-factor sign-in first"
      subtitle="Claude can change the live site, so your account needs a second lock. Turn it on, then start again from Claude."
      footer={<AuthLink href="/profile?tab=security">Open security settings</AuthLink>}
    >
      {null}
    </AuthLayout>
  )
}
