"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { filterValidItems } from "@/lib/card-helpers"
import { daysLeft } from "@/components/home/HomeJobRow"
import { ExamDayChecklist } from "@/components/updates/helpers"
import { UpdateListing } from "@/components/updates/UpdateListing"
import { ROW_SAVE_BUTTON, UpdateRow } from "@/components/updates/UpdateRow"
import { formatDate } from "@/lib/utils"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useFilterOptions } from "@/hooks/useFilterOptions"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"

interface AdmitCardData {
  id: string
  title: string
  slug: string
  examDate: string | null
  downloadUrl: string | null
  status: string | null
  department: { id: string; name: string; slug: string }
}

const SORT_OPTIONS: SortOption[] = [
  { value: "latest", label: "Newest" },
  { value: "exam_date_asc", label: "Exam date (soonest)" },
  { value: "exam_date_desc", label: "Exam date (latest)" },
  { value: "oldest", label: "Oldest posted" },
  { value: "trending", label: "Trending" },
]

const POSTED_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
]

function examCountdown(examDate: string): string {
  const days = daysLeft(examDate)
  if (days === null || days < 0) return " (held)"
  if (days === 0) return " (today)"
  return days === 1 ? " (tomorrow)" : ` (in ${days} days)`
}

export function AdmitCardsClient() {
  const searchParams = useSearchParams()

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("categoryId") ?? "")
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("departmentId") ?? "")
  const [postedWithin, setPostedWithin] = useState(searchParams.get("postedWithin") ?? "")
  const [upcoming, setUpcoming] = useState(searchParams.get("upcoming") === "1")
  const [hasDownload, setHasDownload] = useState(searchParams.get("hasDownload") === "1")
  const [fromDate, setFromDate] = useState(searchParams.get("fromDate") ?? "")
  const [toDate, setToDate] = useState(searchParams.get("toDate") ?? "")
  const [sort, setSort] = useState(searchParams.get("sort") ?? "latest")

  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const { categories, departments } = useFilterOptions()

  const params = useMemo(
    () => ({
      search: debouncedSearch,
      categoryId: selectedCategory,
      departmentId: selectedDepartment,
      postedWithin,
      upcoming: upcoming ? "1" : "",
      hasDownload: hasDownload ? "1" : "",
      fromDate,
      toDate,
      sort,
    }),
    [debouncedSearch, selectedCategory, selectedDepartment, postedWithin, upcoming, hasDownload, fromDate, toDate, sort]
  )

  const { items, ...listing } = useInfiniteListing<AdmitCardData>({ endpoint: "/api/admit-cards", params })

  useListingQuerySync({
    search: debouncedSearch,
    categoryId: selectedCategory,
    departmentId: selectedDepartment,
    postedWithin,
    upcoming: upcoming ? "1" : "",
    hasDownload: hasDownload ? "1" : "",
    fromDate,
    toDate,
    sort,
  })

  const clearFilters = () => {
    setSearch("")
    setSelectedCategory("")
    setSelectedDepartment("")
    setPostedWithin("")
    setUpcoming(false)
    setHasDownload(false)
    setFromDate("")
    setToDate("")
    setSort("latest")
  }

  const categoryName = categories.find((item) => item.id === selectedCategory)?.name
  const departmentName = departments.find((item) => item.id === selectedDepartment)?.name
  const postedName = POSTED_OPTIONS.find((item) => item.value === postedWithin)?.label

  const activeFilters: ActiveFilterChip[] = []
  if (debouncedSearch) activeFilters.push({ id: "search", label: `“${debouncedSearch}”`, onRemove: () => setSearch("") })
  if (categoryName) activeFilters.push({ id: "category", label: categoryName, onRemove: () => setSelectedCategory("") })
  if (departmentName) activeFilters.push({ id: "department", label: departmentName, onRemove: () => setSelectedDepartment("") })
  if (postedWithin) activeFilters.push({ id: "posted", label: postedName ?? `Posted within ${postedWithin}d`, onRemove: () => setPostedWithin("") })
  if (upcoming) activeFilters.push({ id: "upcoming", label: "Upcoming exams", onRemove: () => setUpcoming(false) })
  if (hasDownload) activeFilters.push({ id: "download", label: "Download available", onRemove: () => setHasDownload(false) })
  if (fromDate || toDate) {
    activeFilters.push({
      id: "date",
      label: `Exam date: ${fromDate || "any"} to ${toDate || "any"}`,
      onRemove: () => {
        setFromDate("")
        setToDate("")
      },
    })
  }

  const quickFilters: QuickFilter[] = [
    { id: "upcoming", label: "Upcoming exams", active: upcoming, onToggle: () => setUpcoming((value) => !value) },
    { id: "download", label: "Download available", active: hasDownload, onToggle: () => setHasDownload((value) => !value) },
    { id: "week", label: "This week", active: postedWithin === "7", onToggle: () => setPostedWithin((value) => (value === "7" ? "" : "7")) },
  ]

  const filters: FilterControl[] = [
    {
      kind: "searchable",
      id: "category",
      label: "Category",
      allLabel: "All categories",
      searchPlaceholder: "Search categories",
      options: categories,
      value: selectedCategory,
      onChange: setSelectedCategory,
    },
    {
      kind: "searchable",
      id: "department",
      label: "Department",
      allLabel: "All departments",
      searchPlaceholder: "Search departments",
      options: departments,
      value: selectedDepartment,
      onChange: setSelectedDepartment,
    },
    { kind: "select", id: "posted", label: "Posted", value: postedWithin, options: POSTED_OPTIONS, onChange: setPostedWithin },
    { kind: "dateRange", id: "examDate", label: "Exam date", from: fromDate, to: toDate, onChange: (from, to) => { setFromDate(from); setToDate(to) } },
  ]

  const visibleItems = filterValidItems(items)

  return (
    <UpdateListing
      kind="admit-card"
      title="Admit cards"
      intro="Hall tickets with the exam date and the official download link."
      noun={{ one: "admit card", many: "admit cards" }}
      helper={<ExamDayChecklist />}
      search={{ value: search, onChange: setSearch, placeholder: "Exam or department" }}
      controls={filters}
      toggles={quickFilters}
      activeFilters={activeFilters}
      onClear={clearFilters}
      sort={{ value: sort, options: SORT_OPTIONS, onChange: setSort }}
      listing={listing}
      count={visibleItems.length}
    >
      {visibleItems.map((item) => (
        <li key={item.id} className="min-w-0">
          <UpdateRow
            kind="admit-card"
            href={`/admit-card/${item.slug}`}
            title={item.title}
            department={item.department.name}
            date={item.examDate}
            facts={[item.examDate ? `Exam on ${formatDate(item.examDate)}${examCountdown(item.examDate)}` : "Exam date not announced"]}
            status={item.downloadUrl ? { label: "Ready to download", tone: "good" } : { label: "Not out yet", tone: "muted" }}
            download={item.downloadUrl ? { href: item.downloadUrl, label: "Download" } : null}
            save={<BookmarkButton admitCardId={item.id} variant="ghost" className={ROW_SAVE_BUTTON} />}
          />
        </li>
      ))}
    </UpdateListing>
  )
}
