"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { filterValidItems } from "@/lib/card-helpers"
import { MarksCalculator } from "@/components/updates/MarksCalculator"
import { UpdateListing } from "@/components/updates/UpdateListing"
import { UpdateRow } from "@/components/updates/UpdateRow"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useFilterOptions } from "@/hooks/useFilterOptions"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"

interface AnswerKeyData {
  id: string
  title: string
  slug: string
  pdfUrl: string | null
  description: string | null
  status: string | null
  department: { id: string; name: string; slug: string }
}

const SORT_OPTIONS: SortOption[] = [
  { value: "latest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "trending", label: "Trending" },
]

const POSTED_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
]

export function AnswerKeysClient() {
  const searchParams = useSearchParams()

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("categoryId") ?? "")
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("departmentId") ?? "")
  const [subject, setSubject] = useState(searchParams.get("subject") ?? "")
  const [postedWithin, setPostedWithin] = useState(searchParams.get("postedWithin") ?? "")
  const [hasPdf, setHasPdf] = useState(searchParams.get("hasPdf") === "1")
  const [sort, setSort] = useState(searchParams.get("sort") ?? "latest")

  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const debouncedSubject = useDebouncedValue(subject.trim(), 300)
  const { categories, departments } = useFilterOptions()

  const params = useMemo(
    () => ({
      search: debouncedSearch,
      categoryId: selectedCategory,
      departmentId: selectedDepartment,
      subject: debouncedSubject,
      postedWithin,
      hasPdf: hasPdf ? "1" : "",
      sort,
    }),
    [debouncedSearch, selectedCategory, selectedDepartment, debouncedSubject, postedWithin, hasPdf, sort]
  )

  const { items, ...listing } = useInfiniteListing<AnswerKeyData>({ endpoint: "/api/answer-keys", params })

  useListingQuerySync({
    search: debouncedSearch,
    categoryId: selectedCategory,
    departmentId: selectedDepartment,
    subject: debouncedSubject,
    postedWithin,
    hasPdf: hasPdf ? "1" : "",
    sort,
  })

  const clearFilters = () => {
    setSearch("")
    setSelectedCategory("")
    setSelectedDepartment("")
    setSubject("")
    setPostedWithin("")
    setHasPdf(false)
    setSort("latest")
  }

  const categoryName = categories.find((item) => item.id === selectedCategory)?.name
  const departmentName = departments.find((item) => item.id === selectedDepartment)?.name
  const postedName = POSTED_OPTIONS.find((item) => item.value === postedWithin)?.label

  const activeFilters: ActiveFilterChip[] = []
  if (debouncedSearch) activeFilters.push({ id: "search", label: `“${debouncedSearch}”`, onRemove: () => setSearch("") })
  if (categoryName) activeFilters.push({ id: "category", label: categoryName, onRemove: () => setSelectedCategory("") })
  if (departmentName) activeFilters.push({ id: "department", label: departmentName, onRemove: () => setSelectedDepartment("") })
  if (debouncedSubject) activeFilters.push({ id: "subject", label: `Subject: ${debouncedSubject}`, onRemove: () => setSubject("") })
  if (postedWithin) activeFilters.push({ id: "posted", label: postedName ?? `Posted within ${postedWithin}d`, onRemove: () => setPostedWithin("") })
  if (hasPdf) activeFilters.push({ id: "pdf", label: "PDF available", onRemove: () => setHasPdf(false) })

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
    { kind: "text", id: "subject", label: "Subject", placeholder: "Maths, GK", value: subject, onChange: setSubject },
    { kind: "select", id: "posted", label: "Posted", value: postedWithin, options: POSTED_OPTIONS, onChange: setPostedWithin },
  ]

  const visibleItems = filterValidItems(items)

  return (
    <UpdateListing
      kind="answer-key"
      title="Answer keys"
      intro="Official keys to check your answers and estimate your score."
      noun={{ one: "answer key", many: "answer keys" }}
      helper={<MarksCalculator />}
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
            kind="answer-key"
            href={`/answer-key/${item.slug}`}
            title={item.title}
            department={item.department.name}
            status={item.pdfUrl ? { label: "Key is out", tone: "good" } : { label: "See notice", tone: "muted" }}
            download={item.pdfUrl ? { href: item.pdfUrl, label: "PDF" } : null}
          />
        </li>
      ))}
    </UpdateListing>
  )
}
