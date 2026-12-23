# Semantic search

`/api/search` and `/api/search/advanced` get their ranking from the **chayanjobs-semantic** service: typo-tolerant
search by keywords and meaning in English, Hindi and Hinglish.

| Variable | Value |
| --- | --- |
| `SEMANTIC_SEARCH_URL` | Address of the service. Empty = built-in search |
| `SEMANTIC_SEARCH_KEY` | One of the service's `API_KEYS`. Not needed locally |
| `SEMANTIC_INDEX_GITHUB_TOKEN` | Production only. Fine-grained GitHub token for the `chayanjobs-semantic` repository only, with **Actions: Read and write** |

Run it locally with `npm run search` in a second terminal (needs `../chayanjobs-semantic` and
[uv](https://docs.astral.sh/uv/)).

- The service returns ids only. Posts are read from our database with the usual "approved" filter
  (`src/lib/search-engine.ts`), so an unpublished post never shows up.
- Posts published after the last index lead the first page.
- When public content is published, edited or removed, the site starts the index workflow on GitHub
  (`src/lib/search-index-refresh.ts`, called by `revalidatePublicContent` and the notification routes). One request starts at most one run. The
  workflow also runs once a day, for changes that do not go through the site.
- If the service fails or takes over 1.5 s, the built-in search answers and the service is left alone for 30 s
  (`src/lib/semantic-search.ts`).

## What is searched

Every public post, plus companies, guides (`/docs`) and tools (`/tools`). Guides and tools live in the code, so the
service reads them from `/api/content/static` (`src/lib/site-pages.ts`). A new guide or tool is picked up by the next
index run.

## Related content

Detail pages show "Related on ChayanJobs": pages of any kind about the same thing, from `/v1/related`
(`src/lib/related-content.ts`).

- The answer is cached with the page for a day. If the service is off or down, the block is left out and the older
  "same department" list still shows.
- Only private job and company pages link to private jobs, because copied company jobs are kept out of Google.
- "Guides that help with this" is a list chosen by hand for each kind of post (`src/lib/helpful-pages.ts`). It does not
  need the service.

To list near-identical pages worth merging, run `uv run chayan-semantic duplicates` in `../chayanjobs-semantic`.
