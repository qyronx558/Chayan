import type { Metadata, Viewport } from "next"
import { Bricolage_Grotesque, Source_Serif_4 } from "next/font/google"
import "../globals.css"
import "./quickx.css"
import { AdSlot } from "@/components/ads/AdSlot"
import { EnvironmentBanner } from "@/components/layout/EnvironmentBanner"
import { Providers } from "@/components/layout/Providers"
import { ConsentDefault, EarlyConnections, SiteServices } from "@/components/layout/SiteServices"
import { Colophon } from "@/components/quickx/Colophon"
import { Masthead } from "@/components/quickx/Masthead"
import { ADSENSE_PUBLISHER_ID } from "@/lib/ads/config"
import { isProduction } from "@/lib/app-env"
import { siteConfig } from "@/lib/constants"
import { QUICKX } from "@/lib/quickx/brand"
import { shareImages } from "@/lib/quickx/metadata"
import { loadMenuTopics } from "@/lib/quickx/stories"

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz", "wdth"], variable: "--font-bricolage", display: "swap" })
const sourceSerif = Source_Serif_4({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-source-serif", display: "swap" })

export const metadata: Metadata = {
  title: { default: `${QUICKX.name}: ${QUICKX.tagline}`, template: `%s | ${QUICKX.name}` },
  description: QUICKX.description,
  metadataBase: new URL(siteConfig.url),
  applicationName: QUICKX.name,
  icons: { icon: "/quickx-icon.svg" },
  openGraph: { type: "website", locale: "en_IN", siteName: QUICKX.name, images: shareImages(QUICKX.name) },
  twitter: { card: "summary_large_image" },
  other: { "google-adsense-account": ADSENSE_PUBLISHER_ID },
  ...(isProduction() ? {} : { robots: { index: false, follow: false } }),
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

/** The root layout of QuickX. It shares no header, footer or look with ChayanJobs. */
export default async function QuickXLayout({ children }: { children: React.ReactNode }) {
  const topics = await loadMenuTopics()
  return (
    <html lang="en" suppressHydrationWarning className={`qx ${bricolage.variable} ${sourceSerif.variable}`}>
      <head>
        <ConsentDefault />
      </head>
      <body>
        <EarlyConnections />
        <a href="#main" className="qx-btn qx-btn-solid sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50">
          Skip to the content
        </a>
        <EnvironmentBanner />
        <Providers>
          <Masthead topics={topics} />
          <main id="main">{children}</main>
          <AdSlot position="footer" className="qx-container pb-10" />
          <Colophon topics={topics} />
          <SiteServices />
        </Providers>
      </body>
    </html>
  )
}
