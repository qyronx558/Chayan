import "../landing.css"
import { AdSlot } from "@/components/ads/AdSlot"
import { DataVersionProvider } from "@/components/providers/DataVersion"
import { renderVersion } from "@/lib/data-version"
import { Hero } from "@/components/home/landing/Hero"
import { Categories } from "@/components/home/landing/Categories"
import { Featured } from "@/components/home/landing/Featured"
import { Jobs } from "@/components/home/landing/Jobs"
import { CountryJobs } from "@/components/home/landing/CountryJobs"
import { Updates } from "@/components/home/landing/Updates"
import { Explore } from "@/components/home/landing/Explore"
import { Tools } from "@/components/home/landing/Tools"
import { Blog } from "@/components/home/landing/Blog"
import { CallToAction } from "@/components/home/landing/CallToAction"

export const revalidate = 86400

/**
 * Home page. Header and footer come from the root layout; everything here is
 * scoped under `.cj-home` (see ./landing.css).
 */
export default function HomePage() {
  return (
    <DataVersionProvider version={renderVersion()}>
      <div className="cj-home text-foreground">
        <Hero>
          <Categories />
        </Hero>
        <Jobs />
        <CountryJobs />
        <AdSlot position="homeUpper" className="px-4 pb-12" />
        <Updates />
        <Featured />
        <Explore />
        <Tools />
        <AdSlot position="homeLower" className="px-4 pb-12" />
        <Blog />
        <CallToAction />
      </div>
    </DataVersionProvider>
  )
}
