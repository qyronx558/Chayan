"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { filterValidItems } from "@/lib/card-helpers"
import { ApplicationTracker } from "@/components/jobs/ApplicationTracker"
import { daysLeft } from "@/components/home/HomeJobRow"
import { AdmissionDocuments } from "@/components/updates/helpers"
import { UpdateListing } from "@/components/updates/UpdateListing"
import { UpdateRow, type UpdateStatus } from "@/components/updates/UpdateRow"
import { formatDate } from "@/lib/utils"
import { shortFact } from "@/lib/job-insights"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useFilterOptions } from "@/hooks/useFilterOptions"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"

interface AdmissionData {
  id: string
  title: string
  slug: string
  description: string | null
  startDate: string | null
  lastDate: string | null
  applicationFee: string | null
  pdfUrl: string | null
  status: string | null
  department: { id: string; name: string; slug: string }
}

const SORT_OPTIONS: SortOption[] = [
  { value: "latest", label: "Newest" },
  { value: "last_date_asc", label: "Last date (soonest)" },
  { value: "last_date_desc", label: "Last date (latest)" },
  { value: "start_date_asc", label: "Start date" },
  { value: "oldest", label: "Oldest posted" },
  { value: "trending", label: "Trending" },
]

const POSTED_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
]

function admissionStatus(item: AdmissionData): UpdateStatus {
  const toStart = daysLeft(item.startDate)
  const toEnd = daysLeft(item.lastDate)
  if (toStart !== null && toStart > 0) return { label: "Opens soon", tone: "muted" }
  if (toEnd === null) return { label: "See notice", tone: "muted" }
  if (toEnd < 0) return { label: "Closed", tone: "muted" }
  return toEnd <= 7 ? { label: "Closing soon", tone: "urgent" } : { label: "Open", tone: "good" }
}

function admissionFacts(item: AdmissionData): string[] {
  const fee = shortFact(item.applicationFee, 40)
  return [
    item.lastDate ? `Last date ${formatDate(item.lastDate)}` : "Last date not announced",
    [item.startDate && `Opens ${formatDate(item.startDate)}`, fee && `Fee ${fee}`].filter(Boolean).join(" · "),
  ].filter(Boolean)
}

export function AdmissionsClient() {
  const searchParams = useSearchParams()

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("categoryId") ?? "")
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("departmentId") ?? "")
  const [postedWithin, setPostedWithin] = useState(searchParams.get("postedWithin") ?? "")
  const [openNow, setOpenNow] = useState(searchParams.get("openNow") === "1")
  const [closingSoon, setClosingSoon] = useState(searchParams.get("closingSoon") === "1")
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
      openNow: openNow ? "1" : "",
      closingSoon: closingSoon ? "1" : "",
      hasPdf: hasPdf ? "1" : "",
      fromDate,
      toDate,
      sort,
    }),
    [debouncedSearch, selectedCategory, selectedDepartment, postedWithin, openNow, closingSoon, hasPdf, fromDate, toDate, sort]
  )

  const { items, ...listing } = useInfiniteListing<AdmissionData>({ endpoint: "/api/admissions", params })

  useListingQuerySync({
    search: debouncedSearch,
    categoryId: selectedCategory,
    departmentId: selectedDepartment,
    postedWithin,
    openNow: openNow ? "1" : "",
    closingSoon: closingSoon ? "1" : "",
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
    setOpenNow(false)
    setClosingSoon(false)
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
  if (openNow) activeFilters.push({ id: "openNow", label: "Open now", onRemove: () => setOpenNow(false) })
  if (closingSoon) activeFilters.push({ id: "closing", label: "Closing in 7 days", onRemove: () => setClosingSoon(false) })
  if (hasPdf) activeFilters.push({ id: "pdf", label: "PDF available", onRemove: () => setHasPdf(false) })
  if (fromDate || toDate) {
    activeFilters.push({
      id: "lastDate",
      label: `Last date: ${fromDate || "any"} to ${toDate || "any"}`,
      onRemove: () => {
        setFromDate("")
        setToDate("")
      },
    })
  }

  const quickFilters: QuickFilter[] = [
    { id: "open", label: "Open now", active: openNow, onToggle: () => setOpenNow((value) => !value) },
    { id: "closing", label: "Closing soon", active: closingSoon, onToggle: () => setClosingSoon((value) => !value) },
    { id: "pdf", label: "PDF available", active: hasPdf, onToggle: () => setHasPdf((value) => !value) },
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
    { kind: "dateRange", id: "lastDate", label: "Last date", from: fromDate, to: toDate, onChange: (from, to) => { setFromDate(from); setToDate(to) } },
  ]

  const visibleItems = filterValidItems(items)

  return (
    <UpdateListing
      kind="admission"
      title="Admissions"
      intro="Colleges, universities and entrance exams, with form dates and fees."
      noun={{ one: "admission", many: "admissions" }}
      helper={<AdmissionDocuments />}
      search={{ value: search, onChange: setSearch, placeholder: "Course, college or exam" }}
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
            kind="admission"
            href={`/admission/${item.slug}`}
            title={item.title}
            department={item.department.name}
            date={item.lastDate}
            facts={admissionFacts(item)}
            status={admissionStatus(item)}
            download={item.pdfUrl ? { href: item.pdfUrl, label: "PDF" } : null}
            track={<ApplicationTracker jobId={item.id} type="admission" variant="pill" className="ml-2 !gap-1.5 !px-3" />}
          />
        </li>
      ))}
    </UpdateListing>
  )
}
