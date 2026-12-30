import Link from "next/link"
import type { Metadata } from "next"
import { Clause, LegalPaper } from "@/components/legal/LegalPaper"

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy of ChayanJobs. Learn about how we collect, use, and protect your personal information.",
  openGraph: {
    title: "Privacy Policy - ChayanJobs",
    description: "Understand how ChayanJobs handles your data and protects your privacy.",
  },
}

export default function PrivacyPage() {
  return (
    <LegalPaper kind="privacy" title="Privacy Policy" updated="Last updated: December 30, 2026">

      <Clause title="Information We Collect">
        <p>
          When you visit ChayanJobs, we may collect certain information automatically, including your
          IP address, browser type, operating system, referring URLs, and your interactions with our site.
          If you subscribe to our newsletter or contact us via email, we collect the personal information
          you provide, such as your name and email address.
        </p>
        <p>
          We do not collect sensitive personal data unless you voluntarily provide it. We never collect
          financial information such as bank account details, credit card numbers, or UPI identifiers.
        </p>
      </Clause>

      <Clause title="How We Use Your Information">
        <p>
          The information we collect is used to improve our services, personalize your experience, send
          job alerts and newsletters (only with your consent), and respond to your inquiries.
        </p>
        <p>
          We do not sell, trade, or rent your personal information to third parties. We may share
          aggregated, non-personally identifiable information for analytics and reporting purposes.
        </p>
      </Clause>

      <Clause title="Cookies">
        <p>
          ChayanJobs uses cookies and similar tracking technologies to enhance your browsing experience,
          analyze site traffic, and understand where our visitors come from. Cookies are small text files
          stored on your device by your web browser.
        </p>
        <p>
          You can control cookie preferences through your browser settings. Disabling cookies may affect
          certain features of our website. We use both session cookies (which expire when you close your
          browser) and persistent cookies (which remain until deleted).
        </p>
      </Clause>

      <Clause title="Advertising (Google AdSense and Adsterra)">
        <p>
          ChayanJobs is free because it shows ads served by Google AdSense and Adsterra. Third-party vendors, including
          Google, use cookies to serve ads based on your prior visits to this website or other websites.
          Google&apos;s use of advertising cookies enables it and its partners to serve ads to you based on
          your visits to this site and/or other sites on the Internet.
        </p>
        <p>
          You may opt out of personalised advertising by visiting{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a>.
          You can also opt out of some third-party vendors&apos; use of cookies for personalised advertising at{" "}
          <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">www.aboutads.info</a>{" "}
          or{" "}
          <a href="https://www.youronlinechoices.eu/" target="_blank" rel="noopener noreferrer">www.youronlinechoices.eu</a>.
          Read{" "}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses information from sites that use its services</a>.
        </p>
        <p>
          Visitors in the European Economic Area, the United Kingdom and Switzerland are asked for consent
          through Google&apos;s certified consent message before any personalised ads or analytics cookies are used.
          Elsewhere, our cookie banner lets you decline; you will then see only non-personalised Google ads and
          analytics cookies are turned off. See our <Link href="/cookie-policy">Cookie Policy</Link>.
        </p>
      </Clause>

      <Clause title="Adsterra Ads">
        <p>
          Adsterra and its advertising partners may use cookies or similar technologies, and receive your IP
          address, browser and device details, to choose ads, measure them and prevent fraud. Adsterra has no
          non-personalised option, so if you decline in our cookie banner we do not load its ads at all. Visitors
          in Europe see them only after accepting. Read{" "}
          <a href="https://adsterra.com/privacy-policy-managed/" target="_blank" rel="noopener noreferrer">Adsterra&apos;s privacy policy</a>.
        </p>
      </Clause>

      <Clause title="Site Analytics">
        <p>
          We use Google Analytics to understand how the site is used. On our own servers we keep only
          daily totals, such as how many times a page was viewed and which kind of site referred visitors.
          We do not store your IP address, browser details or a visitor identifier for this purpose.
        </p>
      </Clause>

      <Clause title="Alerts on Your Device">
        <p>
          If you tap Follow and allow notifications, your browser gives us a technical address for this device. We store it with
          the list of jobs and exams you follow, and which alerts were sent, only to send you those alerts. We do not store your
          name, email or IP address with it, or link it to your account. Messages travel through your browser maker&apos;s
          notification service (such as Google, Apple, Mozilla or Microsoft).
        </p>
        <p>
          Choose &ldquo;Stop all alerts&rdquo; in <Link href="/following">Following</Link> to delete this data at once. It is also
          deleted when your browser tells us the address no longer works, and each follow ends after 18 months.
        </p>
      </Clause>

      <Clause title="Free Tools">
        <p>
          Our free tools work inside your browser. The birth date, category, disability, qualification, marks, photos,
          documents and typed text you use in them are not sent to us.
        </p>
        <p>
          If you tick &ldquo;Remember on this device&rdquo;, your details are saved in this browser only, until you untick it, choose
          &ldquo;Clear my details&rdquo; or clear your browser data. If you are signed in and tap &ldquo;Use my profile&rdquo;, the tool
          reads the birth date and qualification already in your account. Your last twenty typing
          test results, and how often you miss each key, are also kept in this browser until you clear them. They are not sent to us.
        </p>
      </Clause>

      <Clause title="Your Rights">
        <p>
          Depending on where you live, laws such as India&apos;s Digital Personal Data Protection Act, 2023,
          the EU and UK GDPR, and US state privacy laws give you rights to access, correct or delete your
          personal data and to withdraw consent. If you have an account you can download or delete your data
          from your profile settings. For anything else, <Link href="/contact">contact us</Link> and we will
          respond within 30 days.
        </p>
      </Clause>

      <Clause title="Third-Party Links">
        <p>
          Our website contains links to external third-party websites, including official government
          portals, examination bodies, and news sources. We are not responsible for the privacy practices
          or content of these external sites.
        </p>
        <p>
          We encourage you to review the privacy policies of any third-party sites you visit. The
          inclusion of a link does not imply endorsement by ChayanJobs.
        </p>
      </Clause>

      <Clause title="Data Security">
        <p>
          We implement reasonable technical and organizational measures to protect your personal
          information against unauthorized access, alteration, disclosure, or destruction.
        </p>
        <p>
          However, no method of transmission over the Internet or electronic storage is 100% secure.
          While we strive to protect your data, we cannot guarantee absolute security.
        </p>
      </Clause>

      <Clause title="Contact">
        <p>
          If you have any questions about this Privacy Policy, please{" "}
          <Link href="/contact">contact us</Link>.
        </p>
      </Clause>
    </LegalPaper>
  )
}
