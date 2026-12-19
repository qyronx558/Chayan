import Link from "next/link"
import type { Metadata } from "next"
import { Clause, LegalPaper } from "@/components/legal/LegalPaper"

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Cookie Policy of ChayanJobs. Learn about how we use cookies and similar tracking technologies.",
  openGraph: {
    title: "Cookie Policy - ChayanJobs",
    description: "Learn about how ChayanJobs uses cookies and similar tracking technologies.",
  },
}

export default function CookiePolicyPage() {
  return (
    <LegalPaper kind="cookies" title="Cookie Policy" updated="Last updated: December 19, 2026">

      <Clause title="What Are Cookies">
        <p>
          Cookies are small text files stored on your device (computer, tablet, or mobile) when you visit a website.
          They help the website remember your preferences, understand how you use the site, and improve your browsing
          experience. Cookies do not contain personally identifiable information on their own.
        </p>
      </Clause>

      <Clause title="How We Use Cookies">
        <p>
          ChayanJobs uses cookies for the following purposes:
        </p>
        <ul>
          <li><strong>Essential Cookies:</strong> Required for the website to function properly. These enable core features like authentication and session management.</li>
          <li><strong>Analytics Cookies:</strong> Help us understand how visitors interact with our website by collecting anonymous data about page visits, time spent, and navigation patterns.</li>
          <li><strong>Preference Cookies:</strong> Remember your settings and preferences, such as theme selection and content filters.</li>
          <li><strong>Advertising Cookies:</strong> Used to deliver relevant advertisements and measure their effectiveness. These may be set by our advertising partners (Google AdSense and Adsterra).</li>
        </ul>
      </Clause>

      <Clause title="Third-Party Cookies">
        <p>
          We may allow third-party service providers to place cookies on your device. These include:
        </p>
        <ul>
          <li><strong>Google AdSense:</strong> Uses cookies to serve personalized advertisements based on your browsing history and interests.</li>
          <li><strong>Adsterra:</strong> Uses cookies or similar technologies to choose ads, measure them and prevent fraud.</li>
          <li><strong>Google Analytics:</strong> Uses cookies to collect anonymous traffic data and analyze site usage.</li>
          <li><strong>Social Media Platforms:</strong> If you share our content via social media buttons, those platforms may set their own cookies.</li>
        </ul>
        <p>
          We do not control third-party cookies. Please review the cookie policies of these third-party providers for more information.
        </p>
      </Clause>

      <Clause title="Managing Cookies">
        <p>
          You can control and manage cookies in several ways:
        </p>
        <ul>
          <li><strong>Cookie Consent Banner:</strong> When you first visit our site, a banner lets you accept or decline. If you decline, Google Analytics stops storing cookies and Google AdSense shows only non-personalised ads and Adsterra ads are not loaded. Visitors in the EEA, the UK and Switzerland see Google&apos;s consent message instead, which lets you choose per purpose and per vendor.</li>
          <li><strong>Browser Settings:</strong> Most browsers allow you to view, block, or delete cookies through their settings. You can typically find these options under the "Privacy" or "Security" section.</li>
          <li><strong>Opt-Out Tools:</strong> You can opt out of Google Analytics by installing the{" "}
            <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">Google Analytics Opt-Out Browser Add-on</a>.
          </li>
        </ul>
        <p>
          Please note that blocking or deleting cookies may affect certain features and functionality of our website.
        </p>
      </Clause>

      <Clause title="Google AdSense">
        <p>
          We use Google AdSense to serve advertisements on our website. Google and its partners may use cookies
          to serve ads based on your previous visits to our site or other websites. You can manage your Google
          ad personalization preferences at{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ad Settings</a>,
          or opt out of many third-party vendors at{" "}
          <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">aboutads.info</a>{" "}
          and{" "}
          <a href="https://www.youronlinechoices.eu/" target="_blank" rel="noopener noreferrer">youronlinechoices.eu</a>.
          See{" "}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses information from sites that use its services</a>.
        </p>
      </Clause>

      <Clause title="Your Consent">
        <p>
          Essential cookies are always on because the site cannot work without them. Analytics and
          personalised advertising depend on your choice in the cookie banner (or in Google&apos;s consent
          message in the EEA, UK and Switzerland). Declining still shows ads, but they are not personalised.
          To change your choice, clear this site&apos;s data in your browser and reload the page; the banner will ask again.
        </p>
      </Clause>

      <Clause title="Contact">
        <p>
          If you have any questions about our Cookie Policy, please{" "}
          <Link href="/contact">contact us</Link>.
        </p>
      </Clause>
    </LegalPaper>
  )
}
