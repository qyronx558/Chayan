"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { filterValidItems } from "@/lib/card-helpers"
import { daysLeft } from "@/components/home/HomeJobRow"
import { RollNumber, useRollNumber } from "@/components/updates/RollNumber"
import { UpdateListing } from "@/components/updates/UpdateListing"
import { ROW_SAVE_BUTTON, UpdateRow, type UpdateStatus } from "@/components/updates/UpdateRow"
import { formatDate } from "@/lib/utils"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useFilterOptions } from "@/hooks/useFilterOptions"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"

interface ResultData {
  id: string
  title: string
  slug: string
  description: string | null
  pdfUrl: string | null
  resultDate: string | null
  status: string | null
  createdAt: string
  department: { id: string; name: string; slug: string }
  category: { id: string; name: string; slug: string }
}

const SORT_OPTIONS: SortOption[] = [
  { value: "latest", label: "Newest" },
  { value: "result_date_asc", label: "Result date (oldest)" },
  { value: "oldest", label: "Oldest posted" },
  { value: "trending", label: "Trending" },
]

const POSTED_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
]

function resultStatus(item: ResultData): UpdateStatus {
  const days = daysLeft(item.resultDate)
  if (days === null) return { label: "See notice", tone: "muted" }
  return days > 0 ? { label: "Awaited", tone: "muted" } : { label: "Declared", tone: "good" }
}

function resultFacts(item: ResultData, roll: string): string[] {
  const days = daysLeft(item.resultDate)
  const facts = [days === null ? "Date not announced" : `${days > 0 ? "Expected" : "Declared"} ${formatDate(item.resultDate)}`]
  if (roll && item.pdfUrl) facts.push(`Look for roll no. ${roll}`)
  return facts
}

export function ResultsClient() {
  const searchParams = useSearchParams()
  const [roll] = useRollNumber()

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("categoryId") ?? "")
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("departmentId") ?? "")
  const [postedWithin, setPostedWithin] = useState(searchParams.get("postedWithin") ?? "")
  const [hasPdf, setHasPdf] = useState(searchParams.get("hasPdf") === "1")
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
      hasPdf: hasPdf ? "1" : "",
      fromDate,
      toDate,
      sort,
    }),
    [debouncedSearch, selectedCategory, selectedDepartment, postedWithin, hasPdf, fromDate, toDate, sort]
  )

  const { items, ...listing } = useInfiniteListing<ResultData>({ endpoint: "/api/results", params })

  useListingQuerySync({
    search: debouncedSearch,
    categoryId: selectedCategory,
    departmentId: selectedDepartment,
    postedWithin,
    hasPdf: hasPdf ? "1" : "",
    fromDate,
    toDate,
    sort,
  })

  const clearFilters = () => {
    setSearch("")
    setSelectedCategory("")
    setSelectedDepartment("")
    setPostedWithin("")
    setHasPdf(false)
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
  if (hasPdf) activeFilters.push({ id: "pdf", label: "PDF available", onRemove: () => setHasPdf(false) })
  if (fromDate || toDate) {
    activeFilters.push({
      id: "date",
      label: `Result date: ${fromDate || "any"} to ${toDate || "any"}`,
      onRemove: () => {
        setFromDate("")
        setToDate("")
      },
    })
  }

  const quickFilters: QuickFilter[] = [
    { id: "pdf", label: "PDF available", active: hasPdf, onToggle: () => setHasPdf((value) => !value) },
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
    { kind: "dateRange", id: "resultDate", label: "Result date", from: fromDate, to: toDate, onChange: (from, to) => { setFromDate(from); setToDate(to) } },
  ]

  const visibleItems = filterValidItems(items)

  return (
    <UpdateListing
      kind="result"
      title="Results"
      intro="Exam results with the date they came out and the official PDF."
      noun={{ one: "result", many: "results" }}
      helper={<RollNumber />}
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
            kind="result"
            href={`/result/${item.slug}`}
            title={item.title}
            department={item.department.name}
            date={item.resultDate}
            facts={resultFacts(item, roll)}
            status={resultStatus(item)}
            download={item.pdfUrl ? { href: item.pdfUrl, label: "PDF" } : null}
            save={<BookmarkButton resultId={item.id} variant="ghost" className={ROW_SAVE_BUTTON} />}
          />
        </li>
      ))}
    </UpdateListing>
  )
}
