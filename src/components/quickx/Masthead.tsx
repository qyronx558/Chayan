import Link from "next/link"
import { Search } from "lucide-react"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { blogUrl, latestUrl, topicUrl } from "@/lib/quickx/brand"
import type { Topic } from "@/lib/quickx/stories"
import { Logo } from "./Logo"
import { SearchForm } from "./SearchForm"
import { TopicMenu } from "./TopicMenu"

export function Masthead({ topics }: { topics: Topic[] }) {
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
            <TopicMenu topics={topics.map(({ name, slug }) => ({ name, slug }))} />
          </div>
        </div>
      </header>
      <nav aria-label="Topics" className="qx-topics max-md:hidden">
        <ul className="qx-container">
          <li>
            <Link href={latestUrl()}>Latest</Link>
          </li>
          {topics.map(({ id, name, slug }) => (
            <li key={id}>
              <Link prefetch={false} href={topicUrl(slug)}>
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
