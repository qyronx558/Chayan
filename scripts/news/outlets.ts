/**
 * Where the news desk looks. An outlet whose robots.txt refuses AI readers does not belong
 * here. That rule is checked again on every run, because publishers change their minds.
 */
export interface Outlet {
  name: string
  /** Outlets of one owner often share a report, so together they count as one. */
  owner: string
  /** Links in the feed must lead to one of these sites. */
  hosts: string[]
  feeds: string[]
  isOfficial?: boolean
  /** Its pages refuse our reader, so only the summary in its feed can be used. */
  hasOnlySummaries?: boolean
}

export const OUTLETS: Outlet[] = [
  { name: "SEBI", owner: "SEBI", hosts: ["sebi.gov.in"], feeds: ["https://www.sebi.gov.in/sebirss.xml"], isOfficial: true },
  { name: "NASA", owner: "NASA", hosts: ["nasa.gov"], feeds: ["https://www.nasa.gov/news-release/feed/"], isOfficial: true },
  { name: "World Health Organization", owner: "WHO", hosts: ["who.int"], feeds: ["https://www.who.int/rss-feeds/news-english.xml"], isOfficial: true },
  { name: "India Today", owner: "India Today Group", hosts: ["indiatoday.in"], feeds: ["https://www.indiatoday.in/rss/home"] },
  { name: "ABP Live", owner: "ABP Network", hosts: ["abplive.com"], feeds: ["https://news.abplive.com/home/feed"] },
  { name: "The New Indian Express", owner: "Express Publications", hosts: ["newindianexpress.com"], feeds: ["https://www.newindianexpress.com/stories.rss"] },
  { name: "Scroll", owner: "Scroll Media", hosts: ["scroll.in"], feeds: ["https://feeds.feedburner.com/ScrollinArticles.rss"] },
  { name: "CNA", owner: "Mediacorp", hosts: ["channelnewsasia.com"], feeds: ["https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml"] },
  { name: "The Straits Times", owner: "SPH Media", hosts: ["straitstimes.com"], feeds: ["https://www.straitstimes.com/news/world/rss.xml"] },
  { name: "Euronews", owner: "Euronews", hosts: ["euronews.com"], feeds: ["https://www.euronews.com/rss?format=mrss"] },
  { name: "CBS News", owner: "Paramount", hosts: ["cbsnews.com"], feeds: ["https://www.cbsnews.com/latest/rss/world"] },
  { name: "PBS News", owner: "PBS", hosts: ["pbs.org"], feeds: ["https://www.pbs.org/newshour/feeds/rss/world"] },
  { name: "NPR", owner: "NPR", hosts: ["npr.org"], feeds: ["https://feeds.npr.org/1004/rss.xml"] },
  { name: "NDTV", owner: "NDTV", hosts: ["ndtv.com"], feeds: ["https://feeds.feedburner.com/ndtvnews-top-stories", "https://feeds.feedburner.com/ndtvsports-latest"], hasOnlySummaries: true },
  {
    name: "Hindustan Times",
    owner: "HT Media",
    hosts: ["hindustantimes.com"],
    feeds: ["https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", "https://www.hindustantimes.com/feeds/rss/world-news/rssfeed.xml"],
  },
  { name: "Mint", owner: "HT Media", hosts: ["livemint.com"], feeds: ["https://www.livemint.com/rss/news", "https://www.livemint.com/rss/companies"] },
  {
    name: "The Times of India",
    owner: "Times Group",
    hosts: ["indiatimes.com"],
    feeds: ["https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms", "https://timesofindia.indiatimes.com/rssfeeds/296589292.cms"],
    hasOnlySummaries: true,
  },
]
