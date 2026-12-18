import type { Metadata, Viewport } from "next"
import { Zilla_Slab, Spectral, Libre_Franklin } from "next/font/google"
import "./globals.css"
import { Suspense } from "react"
import { Providers } from "@/components/layout/Providers"
import { Header } from "@/components/layout/Header"
import { Footer } from "@/components/layout/Footer"
import { ConditionalChrome } from "@/components/layout/ConditionalChrome"
import { HideOnAdmin } from "@/components/layout/HideOnAdmin"
import { ProductTour } from "@/components/onboarding/ProductTour"
import { ActivityTracker } from "@/components/layout/ActivityTracker"
import { TextSize } from "@/components/layout/TextSize"
import { Tracker } from "@/components/analytics/Tracker"
import { ExternalLinkInterceptor } from "@/components/shared/ExternalLinkInterceptor"
import { CookieConsent } from "@/components/layout/CookieConsent"
import { GoogleAnalytics } from "@/components/layout/GoogleAnalytics"
import { AdSenseScript } from "@/components/ads/AdSenseScript"
import { ADSENSE_PUBLISHER_ID } from "@/lib/ads/config"
import { consentDefaultScript } from "@/lib/ads/consent-default"
import { siteConfig } from "@/lib/constants"
import { EnvironmentBanner } from "@/components/layout/EnvironmentBanner"
import { isProduction } from "@/lib/app-env"

const zilla = Zilla_Slab({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-zilla",
  display: "swap",
})

const spectral = Spectral({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-spectral",
  display: "swap",
})

const franklin = Libre_Franklin({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-franklin",
  display: "swap",
})

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.name} - Latest Government Jobs, Results, Admit Cards`,
    template: `%s | ${siteConfig.name}`
  },
  description: siteConfig.description,
  keywords: ["government jobs", "sarkari jobs", "govt jobs", "jobs in india", "sarkari result", "upcoming jobs", "sarkari naukri", "govt job alert"],
  authors: [{ name: siteConfig.name }],
  // Local and dev copies must never show up in search results.
  ...(isProduction() ? {} : { robots: { index: false, follow: false } }),
  metadataBase: new URL(siteConfig.url),
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: siteConfig.name,
    url: siteConfig.url,
    title: `${siteConfig.name} - Latest Government Jobs, Results, Admit Cards`,
    description: siteConfig.description,
    images: [{ url: siteConfig.ogImage, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} - Latest Government Jobs, Results, Admit Cards`,
    description: siteConfig.description,
    images: [siteConfig.ogImage],
  },
  alternates: { canonical: siteConfig.url },
  other: {
    "google-adsense-account": ADSENSE_PUBLISHER_ID,
  },
  verification: process.env.GOOGLE_SEARCH_CONSOLE_ID
    ? { google: process.env.GOOGLE_SEARCH_CONSOLE_ID }
    : undefined,
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: siteConfig.name,
  url: siteConfig.url,
  logo: `${siteConfig.url}/og.png`,
  sameAs: [siteConfig.links.twitter, siteConfig.links.facebook, siteConfig.links.instagram, siteConfig.links.youtube],
  description: siteConfig.description,
}

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteConfig.name,
  url: siteConfig.url,
  description: siteConfig.description,
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${siteConfig.url}/search?q={search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${zilla.variable} ${spectral.variable} ${franklin.variable}`}
    >
      <head>
        {isProduction() && <script dangerouslySetInnerHTML={{ __html: consentDefaultScript() }} />}
      </head>
      <body>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
        {process.env.NEXT_PUBLIC_GA_ID && (
          <>
            <link rel="preconnect" href="https://www.googletagmanager.com" />
            <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
          </>
        )}
        <link rel="preconnect" href="https://pagead2.googlesyndication.com" />
        <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <EnvironmentBanner />
        <Providers>
          <ConditionalChrome header={<Header />} footer={<Footer />}>
            {children}
          </ConditionalChrome>
          <HideOnAdmin>
            <ProductTour />
          </HideOnAdmin>
          <TextSize />
          <ActivityTracker />
          <ExternalLinkInterceptor />
          <Suspense fallback={null}>
            <Tracker />
          </Suspense>
          <HideOnAdmin>
            <CookieConsent />
          </HideOnAdmin>
          {/* Analytics and ads only on the live site, so test traffic never mixes in. */}
          {isProduction() && (
            <Suspense fallback={null}>
              <GoogleAnalytics />
              <AdSenseScript />
            </Suspense>
          )}
        </Providers>
      </body>
    </html>
  )
}
