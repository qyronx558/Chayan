"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { BookmarkButton } from "@/components/layout/BookmarkButton"
import { filterValidItems } from "@/lib/card-helpers"
import { StudyTips } from "@/components/updates/helpers"
import { UpdateListing } from "@/components/updates/UpdateListing"
import { ROW_SAVE_BUTTON, UpdateRow } from "@/components/updates/UpdateRow"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useFilterOptions } from "@/hooks/useFilterOptions"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"

interface SyllabusData {
  id: string
  title: string
  slug: string
  description: string | null
  subjects: string | null
  pdfUrl: string | null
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

const getSubjectsList = (subjects: string | null): string[] => {
  if (!subjects) return []
  try {
    const parsed = JSON.parse(subjects)
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [subjects]
  } catch {
    return subjects.split(",").map((subject) => subject.trim()).slice(0, 3)
  }
}

export function SyllabusClient() {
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

  const { items, ...listing } = useInfiniteListing<SyllabusData>({ endpoint: "/api/syllabus", params })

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
    { kind: "text", id: "subject", label: "Subject", placeholder: "Maths, Reasoning", value: subject, onChange: setSubject },
    { kind: "select", id: "posted", label: "Posted", value: postedWithin, options: POSTED_OPTIONS, onChange: setPostedWithin },
  ]

  const visibleItems = filterValidItems(items)

  return (
    <UpdateListing
      kind="syllabus"
      title="Syllabus"
      intro="Topics and exam pattern for each exam, with the official PDF."
      noun={{ one: "syllabus", many: "syllabi" }}
      helper={<StudyTips />}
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
            kind="syllabus"
            href={`/syllabus/${item.slug}`}
            title={item.title}
            department={item.department.name}
            facts={getSubjectsList(item.subjects).length > 0 ? [getSubjectsList(item.subjects).join(", ")] : []}
            status={item.pdfUrl ? { label: "PDF available", tone: "good" } : { label: "Topics online", tone: "muted" }}
            download={item.pdfUrl ? { href: item.pdfUrl, label: "PDF" } : null}
            save={<BookmarkButton syllabusId={item.id} variant="ghost" className={ROW_SAVE_BUTTON} />}
          />
        </li>
      ))}
    </UpdateListing>
  )
}
