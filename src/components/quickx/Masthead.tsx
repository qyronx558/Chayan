import Link from "next/link"
import { Search } from "lucide-react"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { blogUrl, latestUrl, topicUrl } from "@/lib/quickx/brand"
import type { MenuTopic } from "@/lib/quickx/topics"
import { Logo } from "./Logo"
import { SearchForm } from "./SearchForm"
import { TopicMenu, type MenuEntry } from "./TopicMenu"

function menuLinks(topics: MenuTopic[]): MenuEntry[] {
  return [
    { label: "Front page", href: blogUrl(), children: [] },
    { label: "Latest", href: latestUrl(), children: [] },
    ...topics.map((topic) => ({
      label: topic.name,
      href: topicUrl(topic),
      children: topic.subtopics.map((subtopic) => ({ label: subtopic.name, href: topicUrl(subtopic) })),
    })),
  ]
}

export function Masthead({ topics }: { topics: MenuTopic[] }) {
  return (
    <>
      <header className="qx-masthead sticky top-0">
        <div className="qx-container qx-masthead-row">
          <Logo />
          <SearchForm id="masthead-search" className="max-md:hidden" />
          <div className="flex items-center gap-1">
            <Link href={blogUrl("/search")} aria-label="Search" className="qx-icon-btn md:hidden">
              <Search className="h-5 w-5" aria-hidden />
            </Link>
            <ThemeToggle />
            <TopicMenu links={menuLinks(topics)} />
          </div>
        </div>
      </header>
      <nav aria-label="Topics" className="qx-topics max-md:hidden">
        <ul className="qx-container">
          <li>
            <Link href={latestUrl()}>Latest</Link>
          </li>
          {topics.map((topic) => (
            <li key={topic.id}>
              <Link prefetch={false} href={topicUrl(topic)}>
                {topic.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
