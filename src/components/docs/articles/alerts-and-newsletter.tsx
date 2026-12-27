import { isFeatureEnabled } from "@/lib/features"
import Link from "next/link"
import { Callout, DocSection, InfoTable, UiPath } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "alerts-and-newsletter",
  title: "Alerts and the newsletter",
  description: "Follow a job or exam to hear about it on your phone, and get the newsletter by email.",
  group: "account",
  minutes: 4,
  toc: [
    { id: "kinds", title: "Ways to stay updated" },
    { id: "alerts", title: "Follow a job or exam" },
    { id: "iphone", title: "On iPhone and iPad" },
    { id: "bell", title: "The bell" },
    { id: "newsletter", title: "The newsletter" },
    { id: "stop", title: "Turning things off" },
  ],
}

export default function Body() {
  return (
    <>
      <DocSection id="kinds" title="Ways to stay updated">
        <InfoTable
          head={["Way", "What it is", "Needs an account"]}
          rows={[
            ["Follow", "A notification on your phone or computer about one job or exam", "No"],
            ["Newsletter", "A regular email with new jobs, results and admit cards", "No"],
            ["The bell", "New announcements on the site, and replies to your comments when signed in", "No"],
            ["Notifications page", "Public announcements and important notices", "No"],
          ]}
        />
      </DocSection>

      <DocSection id="alerts" title="Follow a job or exam">
        {!isFeatureEnabled("pushAlerts") && (
          <Callout tone="note" title="Coming soon">The Follow button is being tested and is not on the site yet.</Callout>
        )}
        <p>
          Tap <strong>Follow</strong> on a job, admit card, answer key, result or exam page, then allow notifications when your
          browser asks. You hear from us when:
        </p>
        <ul>
          <li>the admit card, answer key or result is published on ChayanJobs;</li>
          <li>the last date or other details change;</li>
          <li>the form closes in 3 days or less.</li>
        </ul>
        <Callout tone="tip" title="Keep checking the official site near important dates">
          We read official websites several times a day, so an alert usually arrives within a few hours of the release, not at
          the same minute.
        </Callout>
        <p>
          <Link href="/following">Following</Link> lists what this device follows. Each phone or computer has its own list, so
          tap Follow on every device where you want alerts.
        </p>
      </DocSection>

      <DocSection id="iphone" title="On iPhone and iPad">
        <p>
          Apple allows alerts only for sites on your home screen. In Safari tap <UiPath items={["Share", "Add to Home Screen"]} />,
          open ChayanJobs from your home screen, then tap Follow there.
        </p>
      </DocSection>

      <DocSection id="bell" title="The bell">
        <p>
          The bell in the header turns red and shows how many notifications you have not opened. Without an account it counts
          new public announcements, and clears when you open the Notifications page. When you are signed in, it counts your own unread announcements and replies. Choose what appears there in{" "}
          <UiPath items={["Profile", "Notifications"]} />. The bell does not list every new post: follow a job to be told about it.
        </p>
      </DocSection>

      <DocSection id="newsletter" title="The newsletter">
        <p>
          Enter your email in the box in the footer of any page. You get a digest of new jobs, results and admit cards on Monday,
          Wednesday, Friday and Saturday mornings, when there is something new.
        </p>
      </DocSection>

      <DocSection id="stop" title="Turning things off">
        <ul>
          <li>Tap <strong>Following</strong> on a page to stop its alerts, or use <Link href="/following">Following</Link> to stop them all.</li>
          <li>You can also block notifications for ChayanJobs in your browser settings.</li>
          <li>Every newsletter email has an unsubscribe link at the bottom.</li>
        </ul>
      </DocSection>
    </>
  )
}
