import { expect, it } from "vitest"
import { articleJsonLd } from "@/lib/quickx/article-json-ld"
import { bylineOf } from "@/lib/quickx/byline"
import type { Article } from "@/lib/quickx/stories"

it("credits unsigned and team articles to the publication, and named writers to themselves", () => {
  const team = { name: "QuickX Team", type: "Organization" }
  expect([null, " ", "ChayanJobs Team"].map(bylineOf)).toEqual([team, team, team])
  expect(bylineOf("Asha Rao")).toEqual({ name: "Asha Rao", type: "Person" })
})

it("describes the article for search engines", () => {
  const article = { slug: "repo-rate", title: "Repo rate", content: "<p>Two words</p>", image: null, author: "ChayanJobs Team", tags: null, excerpt: null, category: null } as Article
  expect(articleJsonLd(article)).toMatchObject({
    wordCount: 2,
    author: { "@type": "Organization" },
    publisher: { name: "QuickX", parentOrganization: { name: "ChayanJobs" } },
    image: [expect.stringMatching(/\/blog\/repo-rate\/share-image$/)],
  })
})
