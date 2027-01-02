import { describe, expect, it } from "vitest"
import { articleUrl, blogUrl, latestUrl, quickxLinkProps, readTagSlug, tagSlug, tagUrl, topicUrl } from "@/lib/quickx/brand"
import { pageCount, parsePageSegments, parseTopicPath, STORIES_PER_PAGE } from "@/lib/quickx/paging"
import { blogPostSchema, blogTopicSchema } from "@/lib/validations"

describe("addresses", () => {
  it("leaves the page number out of the first page", () => {
    expect(topicUrl({ slug: "ai" })).toBe("/blog/topic/ai")
    expect(topicUrl({ slug: "ai" }, 2)).toBe("/blog/topic/ai/page/2")
    expect(topicUrl({ slug: "tools", parent: { slug: "ai" } }, 2)).toBe("/blog/topic/ai/tools/page/2")
    expect(latestUrl(1)).toBe("/blog/latest")
    expect(articleUrl("repo-rate")).toBe("/blog/repo-rate")
  })

  it("gives a tag one address, whatever its spacing and case", () => {
    expect(tagSlug("  Repo  Rate ")).toBe("repo-rate")
    expect(tagUrl("Q&A")).toBe("/blog/tag/q%26a")
  })

  it("reads the tag back from its address", () => {
    expect(readTagSlug("q%26a")).toBe("q&a")
    expect(readTagSlug("Repo%20Rate")).toBe("repo-rate")
    expect(readTagSlug("100%")).toBe("100%")
  })

  it("opens only QuickX pages in a new tab", () => {
    expect(quickxLinkProps(blogUrl())).toMatchObject({ target: "_blank" })
    expect(quickxLinkProps("/blog/post")).toMatchObject({ target: "_blank" })
    expect(quickxLinkProps("/blogger")).toEqual({})
    expect(quickxLinkProps("/jobs")).toEqual({})
  })
})

describe("paging", () => {
  it.each([
    [undefined, 1],
    [["page", "2"], 2],
    [["page", "1"], null],
    [["page", "0"], null],
    [["page", "02"], null],
    [["page", "x"], null],
    [["page"], null],
    [["other", "2"], null],
    [["page", "2", "3"], null],
  ])("%j is page %s", (segments, page) => expect(parsePageSegments(segments)).toBe(page))

  it.each([
    [["ai"], { slugs: ["ai"], page: 1 }],
    [["ai", "page", "2"], { slugs: ["ai"], page: 2 }],
    [["ai", "tools", "page", "3"], { slugs: ["ai", "tools"], page: 3 }],
    [["ai", "page", "1"], null],
    [["page", "2"], null],
    [["ai", "tools", "more"], null],
  ])("reads the topics and page of %j", (segments, path) => expect(parseTopicPath(segments)).toEqual(path))

  it("counts pages, with one for an empty list", () => {
    expect([0, 1, STORIES_PER_PAGE, STORIES_PER_PAGE + 1].map(pageCount)).toEqual([1, 1, 1, 2])
  })
})

it("does not let an article take the address of a page", () => {
  expect(blogPostSchema.safeParse({ title: "Latest", slug: "latest" }).success).toBe(false)
  expect(blogPostSchema.safeParse({ title: "Latest", slug: "latest-news" }).success).toBe(true)
})

it.each(["page", "AI", "how ai works", "a--b", "a/b", ""])("does not accept %j as a topic's address", (slug) => {
  expect(blogTopicSchema.safeParse({ name: "Topic", slug }).success).toBe(false)
})
