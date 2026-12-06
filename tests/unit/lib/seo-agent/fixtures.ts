import type { SeoDoc } from "@/lib/seo/types"
import type { AgentPage } from "@/lib/seo-agent/agents/common"

export const NOW = new Date("2026-12-06T00:00:00Z")

/** A job page with a weak title and no quick answer: the kind of page the agents fix. */
export function jobDoc(over: Partial<SeoDoc> = {}): SeoDoc {
  return {
    type: "JOB",
    id: "j1",
    slug: "ssc-cgl-2026",
    path: "/apply/ssc-cgl-2026",
    title: "SSC CGL 2026 Notification",
    live: true,
    body:
      "Staff Selection Commission (SSC) has released the CGL 2026 notification for 14,582 posts. " +
      "Graduates aged 18 to 32 can apply online before 31 December 2026. The application fee is Rs 100. " +
      Array.from({ length: 140 }, (_, i) => `detail${i}`).join(" ") +
      "\n- list item",
    summary: "SSC has released the CGL 2026 notification for 14,582 posts. Apply online before 31 December 2026.",
    metaTitle: "SSC CGL",
    metaDescription: "SSC CGL 2026: 14,582 vacancies. Check eligibility, age limit, fee and selection process and apply online before the last date of 31 December.",
    autoDescription: false,
    focusKeyword: null,
    tldr: null,
    faqCount: 2,
    noindex: false,
    hasImage: true,
    primaryDate: new Date("2026-12-31"),
    closesAt: new Date("2026-12-31"),
    officialLink: "https://ssc.gov.in/notice.pdf",
    facts: { vacancies: true, lastDate: true, fee: true, age: true },
    schemaMissing: [],
    thin: false,
    updatedAt: new Date("2026-12-01"),
    createdAt: new Date("2026-11-20"),
    vars: { title: "SSC CGL 2026 Notification", type: "Gov job", site: "ChayanJobs", organization: "Staff Selection Commission", year: "2026", vacancies: "14,582", lastDate: "31 December 2026" },
    ...over,
  }
}

export function agentPage(doc: SeoDoc = jobDoc(), over: Partial<AgentPage> = {}): AgentPage {
  return {
    taskId: `t-${doc.id}`,
    entityType: doc.type,
    entityId: doc.id,
    doc,
    overrides: { metaTitle: null, metaDescription: null, focusKeyword: null, tldr: null, faq: null, noindex: false, relatedLinks: null },
    sourceHash: "h",
    ...over,
  } as AgentPage
}
