import type { Metadata } from "next"
import type { ReactNode } from "react"
import DowryClient from "@/components/tools/DowryClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"
import { DOWRY_SOURCES } from "@/lib/tools/dowry"
import { formatDay } from "@/lib/tools/age"

export const metadata: Metadata = {
  title: "Dowry Calculator: The Answer Is ₹0, and What the Law Says",
  description: "Fill in the groom's details, press Predict and watch a funny short film. An awareness page, not a rate list. Check if a gift is dowry, see the punishment and get help numbers.",
  alternates: { canonical: "/tools/dowry-calculator" },
}

const FAQ: ToolFaq[] = [
  { q: "Why does the calculator always say ₹0?", a: "Giving, taking and asking for dowry are all crimes in India. No job, degree or income makes an amount fair, so this page will never show one." },
  { q: "Is asking for dowry a crime if nothing was paid?", a: "Yes. Section 4 of the Dowry Prohibition Act punishes the demand itself, direct or indirect, with 6 months to 2 years in jail and a fine of up to ₹10,000." },
  { q: "My family already paid. Will I be punished if I complain?", a: "Section 7(3) of the Act says a statement made by the person wronged by the offence does not subject that person to prosecution under the Act. Call 15100 for free legal advice about your own case." },
  { q: "Who can complain?", a: "The person wronged, her parents or other relatives, or a recognised welfare organisation. A court can also act on a police report." },
  { q: "Who owns dowry that was already given?", a: "The woman does. Under section 6, anyone else who received it must hand it to her within three months. Not doing so is punished too." },
  { q: "Is mahr dowry?", a: "No. The Act says dower or mahr under Muslim personal law is not dowry." },
]

function Source({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-ap-info underline underline-offset-4">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

const PRACTICE: { title: string; text: ReactNode }[] = [
  { title: "It is still common", text: <>A World Bank blog on about 40,000 marriages in villages from 1960 to 2008 found dowry was paid in <Source href="https://blogs.worldbank.org/developmenttalk/evolution-dowry-rural-india-1960-2008">95 percent of them</Source>, often worth several years of a household&apos;s income.</> },
  { title: "His degree and job are used to ask for more", text: <>Research links dowry to the <Source href="https://docs.iza.org/dp16135.pdf">groom&apos;s education and earnings</Source>. The law gives his family no right to ask for that.</> },
  { title: "It rarely goes by its name", text: "People say gift, help, custom, a car for her comfort, or the wedding expenses. If it is asked for because of the marriage, the name changes nothing." },
  { title: "It can go on after the wedding", text: "The Act covers property given at any time after the marriage, so later demands for money or goods count as well." },
]

const PUNISHMENTS = [
  { act: "Giving or taking dowry, or helping with it", law: "Dowry Prohibition Act, section 3", punishment: "Jail for 5 years or more, and a fine of at least ₹15,000 or the value of the dowry, whichever is more" },
  { act: "Asking for dowry", law: "Dowry Prohibition Act, section 4", punishment: "Jail from 6 months to 2 years, and a fine of up to ₹10,000" },
  { act: "Offering money or property for a marriage in an advertisement", law: "Dowry Prohibition Act, section 4A", punishment: "Jail from 6 months to 5 years, or a fine of up to ₹15,000" },
  { act: "Cruelty by the husband or his relatives", law: "Bharatiya Nyaya Sanhita, section 85", punishment: "Jail for up to 3 years, and a fine" },
  { act: "Dowry death within 7 years of marriage", law: "Bharatiya Nyaya Sanhita, section 80", punishment: "Jail from 7 years to life" },
]

export default function Page() {
  return (
    <ToolShell slug="dowry-calculator" title="Dowry calculator" subtitle="Fill in the groom's details, press Predict and watch what happens." disclaimer="This page explains the law in simple words. It is not legal advice." faq={FAQ}>
      <DowryClient />

      <section aria-labelledby="punishment" className="mt-14">
        <h2 id="punishment" className="cj-h2">
          What the law punishes
        </h2>
        <ul className="cj-card mt-5 divide-y px-5">
          {PUNISHMENTS.map(({ act, law, punishment }) => (
            <li key={law} className="grid gap-x-8 gap-y-1 py-4 md:grid-cols-2">
              <p>
                <b className="block text-foreground">{act}</b>
                <span className="text-sm text-muted-foreground">{law}</span>
              </p>
              <p className="text-foreground">{punishment}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Under the Dowry Prohibition Act, a court can give less than the lowest jail term only for special reasons that it writes down. Sources: <Source href={DOWRY_SOURCES.act.url}>{DOWRY_SOURCES.act.label}</Source> and <Source href={DOWRY_SOURCES.sanhita.url}>{DOWRY_SOURCES.sanhita.label}</Source>. Checked on {formatDay(DOWRY_SOURCES.act.checkedOn)}.
        </p>
      </section>

      <section aria-labelledby="practice" className="mt-14">
        <h2 id="practice" className="cj-h2">
          How dowry works today
        </h2>
        <dl className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
          {PRACTICE.map(({ title, text }) => (
            <div key={title}>
              <dt className="text-lg font-bold text-foreground">{title}</dt>
              <dd className="mt-1 leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="tool-soft mt-7 p-5 leading-relaxed text-foreground sm:p-6">
          India recorded <b>5,737 dowry deaths in 2024</b>, almost 16 a day, and 12,343 cases under the Dowry Prohibition Act. These are National Crime Records Bureau figures as reported by <Source href="https://m.thewire.in/article/women/16-dowry-deaths-every-day-in-2024-ncrb-data-shows">The Wire</Source>.
        </p>
      </section>
    </ToolShell>
  )
}
