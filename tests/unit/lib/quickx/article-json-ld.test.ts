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

it("marks newsroom stories as news and names their sources", () => {
  const news = { sources: [{ name: "NASA", url: "https://www.nasa.gov/a", isOfficial: true }], updates: 1, updatedAt: new Date("2027-01-02T12:00:00Z") }
  const article = { slug: "launch", title: "Launch", content: "<p>Lift-off</p>", author: "QuickX Team", news } as unknown as Article
  expect(articleJsonLd(article)).toMatchObject({ "@type": "NewsArticle", citation: ["https://www.nasa.gov/a"], dateModified: news.updatedAt })
  expect(articleJsonLd({ ...article, news: null })).toMatchObject({ "@type": "Article", citation: undefined })
})
