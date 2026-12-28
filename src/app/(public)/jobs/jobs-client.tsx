"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ClipboardCheck, ListChecks, Loader2, SearchX, TriangleAlert } from "lucide-react"
import { filterValidItems } from "@/lib/card-helpers"
import { InlineAds } from "@/components/ads/InlineAds"
import { BeforeYouApply } from "@/components/jobs/BeforeYouApply"
import { GovJobPreview } from "@/components/jobs/GovJobPreview"
import { GovJobRow, type GovListJob } from "@/components/jobs/GovJobRow"
import { PrivateJobRowSkeleton } from "@/components/private/PrivateJobRow"
import { ActiveFilters, ListFilterBar, ListSearchBar, LocationSelect, PillSelect } from "@/components/listing/ListFilters"
import { ListMessage } from "@/components/listing/ListMessage"
import type { ActiveFilterChip, FilterControl, QuickFilter, SortOption } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useFilterOptions } from "@/hooks/useFilterOptions"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"
import { useSplitList } from "@/hooks/useSplitList"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"
import { useDistricts } from "@/hooks/useDistricts"
import { districtPagePath, statePagePath } from "@/lib/locations"

/** Quick links to the most-searched states. */
const POPULAR_STATES = [
  { slug: "uttar-pradesh", name: "Uttar Pradesh" },
  { slug: "bihar", name: "Bihar" },
  { slug: "rajasthan", name: "Rajasthan" },
  { slug: "maharashtra", name: "Maharashtra" },
  { slug: "madhya-pradesh", name: "Madhya Pradesh" },
  { slug: "andhra-pradesh", name: "Andhra Pradesh" },
]

const rowId = (job: GovListJob) => `gj-${job.id}`

const SORT_OPTIONS: SortOption[] = [
  { value: "latest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "last_date_asc", label: "Closing soon" },
  { value: "last_date_desc", label: "Closing last" },
  { value: "name_asc", label: "Name A–Z" },
]

const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "ACTIVE", label: "Active" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "EXPIRED", label: "Expired" },
]

const POSTED_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
]

/** Who a vacancy is open to. Shown as the tabs of the page. */
const LEVELS = [
  { value: "", label: "All" },
  { value: "central", label: "Central" },
  { value: "state", label: "State" },
  { value: "district", label: "District" },
]

/**
 * Locks the listing to "everything a resident of this state/district can apply for"
 * (used by /jobs/state/[state] and /jobs/district/[state]/[district]).
 */
export interface JobsPreset {
  eligibleState: string
  eligibleDistrict?: string
  heading: string
  intro: string
}

export function JobsClient({ preset }: { preset?: JobsPreset } = {}) {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("categoryId") ?? "")
  const [selectedDepartment, setSelectedDepartment] = useState(searchParams.get("departmentId") ?? "")
  // Legacy links (/jobs?stateId=<id>) keep working; new filters use slugs for SEO.
  const [selectedState, setSelectedState] = useState(searchParams.get("stateId") ?? "")
  const [level, setLevelRaw] = useState(() => {
    const raw = (searchParams.get("level") ?? "").toLowerCase()
    return ["central", "state", "district"].includes(raw) ? raw : ""
  })
  const [stateSlug, setStateSlugRaw] = useState(searchParams.get("state") ?? "")
  const [districtSlug, setDistrictSlugRaw] = useState(searchParams.get("district") ?? "")
  const [selectedStatus, setSelectedStatus] = useState(searchParams.get("status") ?? "")
  const [qualification, setQualification] = useState(searchParams.get("qualification") ?? "")
  const [minVacancies, setMinVacancies] = useState(searchParams.get("minVacancies") ?? "")
  const [lastDateFrom, setLastDateFrom] = useState(searchParams.get("fromDate") ?? "")
  const [lastDateTo, setLastDateTo] = useState(searchParams.get("toDate") ?? "")
  const [postedWithin, setPostedWithin] = useState(searchParams.get("postedWithin") ?? "")
  const [closingSoon, setClosingSoon] = useState(searchParams.get("closingSoon") === "1")
  const [hasApplyLink, setHasApplyLink] = useState(searchParams.get("hasApplyLink") === "1")
  const [sort, setSort] = useState(searchParams.get("sort") ?? "latest")

  const [nowMs] = useState(() => Date.now())

  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const debouncedQualification = useDebouncedValue(qualification.trim(), 300)

  const { categories, departments, states } = useFilterOptions({ includeStates: true })
  const { districts, loading: districtsLoading } = useDistricts(preset ? preset.eligibleState : stateSlug)

  // Parent changes clear their children: level → state → district.
  // Central jobs have no state/district, so "Central" clears them, and picking a
  // state/district while on "Central" widens the level back to "All".
  // A district only makes sense for district-level jobs.
  const setLevel = (next: string) => {
    setLevelRaw(next)
    if (next === "central") {
      setStateSlugRaw("")
      setDistrictSlugRaw("")
    }
    if (next === "state") setDistrictSlugRaw("")
  }
  const setStateSlug = (next: string) => {
    setStateSlugRaw(next)
    setDistrictSlugRaw("")
    if (next && level === "central") setLevelRaw("")
  }
  const setDistrictSlug = (next: string) => {
    setDistrictSlugRaw(next)
    if (next && (level === "central" || level === "state")) setLevelRaw("")
  }

  const params = useMemo(
    () => ({
      search: debouncedSearch,
      categoryId: selectedCategory,
      departmentId: selectedDepartment,
      stateId: selectedState,
      level: preset ? "" : level,
      state: preset ? "" : stateSlug,
      district: preset ? "" : districtSlug,
      eligibleState: preset?.eligibleState ?? "",
      eligibleDistrict: preset?.eligibleDistrict ?? "",
      status: selectedStatus,
      qualification: debouncedQualification,
      minVacancies: minVacancies ? Number(minVacancies) : "",
      fromDate: lastDateFrom,
      toDate: lastDateTo,
      postedWithin,
      closingSoon: closingSoon ? "1" : "",
      hasApplyLink: hasApplyLink ? "1" : "",
      sort,
    }),
    [
      debouncedSearch,
      selectedCategory,
      selectedDepartment,
      selectedState,
      level,
      stateSlug,
      districtSlug,
      preset,
      selectedStatus,
      debouncedQualification,
      minVacancies,
      lastDateFrom,
      lastDateTo,
      postedWithin,
      closingSoon,
      hasApplyLink,
      sort,
    ]
  )

  const {
    items: jobs,
    total,
    hasMore,
    loading,
    refreshing,
    loadingMore,
    error,
    loadMoreError,
    loadMore,
    retry,
    sentinelRef,
  } = useInfiniteListing<GovListJob>({ endpoint: "/api/jobs", params })

  const visibleJobs = useMemo(() => filterValidItems(jobs), [jobs])
  // Desktop split view: the selected job lives in ?job= so it survives refresh and can be shared.
  const { splitView, selected: selectedJob, select: selectJob, selectedSlug } = useSplitList(visibleJobs, searchParams.get("job") ?? "", rowId)

  useListingQuerySync({
    search: debouncedSearch,
    categoryId: selectedCategory,
    departmentId: selectedDepartment,
    stateId: selectedState,
    level: preset ? undefined : level,
    state: preset ? undefined : stateSlug,
    district: preset ? undefined : districtSlug,
    status: selectedStatus,
    qualification: debouncedQualification,
    minVacancies,
    fromDate: lastDateFrom,
    toDate: lastDateTo,
    postedWithin,
    closingSoon: closingSoon ? "1" : "",
    hasApplyLink: hasApplyLink ? "1" : "",
    sort,
    job: selectedSlug,
  })

  const clearFilters = () => {
    setSearch("")
    setSelectedCategory("")
    setSelectedDepartment("")
    setSelectedState("")
    setLevel("")
    setStateSlug("")
    setSelectedStatus("")
    setQualification("")
    setMinVacancies("")
    setLastDateFrom("")
    setLastDateTo("")
    setPostedWithin("")
    setClosingSoon(false)
    setHasApplyLink(false)
    setSort("latest")
  }

  const categoryName = categories.find((item) => item.id === selectedCategory)?.name
  const departmentName = departments.find((item) => item.id === selectedDepartment)?.name
  const stateName = states.find((item) => item.id === selectedState)?.name
  const statusName = STATUS_OPTIONS.find((item) => item.value === selectedStatus)?.label
  const postedName = POSTED_OPTIONS.find((item) => item.value === postedWithin)?.label

  const activeFilters: ActiveFilterChip[] = []
  if (debouncedSearch) activeFilters.push({ id: "search", label: `“${debouncedSearch}”`, onRemove: () => setSearch("") })
  if (categoryName) activeFilters.push({ id: "category", label: categoryName, onRemove: () => setSelectedCategory("") })
  if (departmentName) activeFilters.push({ id: "department", label: departmentName, onRemove: () => setSelectedDepartment("") })
  if (stateName) activeFilters.push({ id: "stateId", label: stateName, onRemove: () => setSelectedState("") })
  if (!preset && stateSlug) {
    const name = states.find((s) => s.slug === stateSlug)?.name ?? stateSlug
    activeFilters.push({ id: "state", label: name, onRemove: () => setStateSlug("") })
  }
  if (!preset && districtSlug) {
    const name = districts.find((d) => d.slug === districtSlug)?.name ?? districtSlug
    activeFilters.push({ id: "district", label: name, onRemove: () => setDistrictSlug("") })
  }
  if (selectedStatus) activeFilters.push({ id: "status", label: statusName ?? selectedStatus, onRemove: () => setSelectedStatus("") })
  if (debouncedQualification) activeFilters.push({ id: "qualification", label: `Qualification: ${debouncedQualification}`, onRemove: () => setQualification("") })
  if (minVacancies) activeFilters.push({ id: "vacancies", label: `${minVacancies}+ vacancies`, onRemove: () => setMinVacancies("") })
  if (lastDateFrom || lastDateTo) {
    activeFilters.push({
      id: "lastDate",
      label: `Last date: ${lastDateFrom || "any"} to ${lastDateTo || "any"}`,
      onRemove: () => {
        setLastDateFrom("")
        setLastDateTo("")
      },
    })
  }
  if (postedWithin) activeFilters.push({ id: "posted", label: `Posted: ${postedName?.toLowerCase() ?? `last ${postedWithin} days`}`, onRemove: () => setPostedWithin("") })
  if (closingSoon) activeFilters.push({ id: "closing", label: "Closing in 7 days", onRemove: () => setClosingSoon(false) })
  if (hasApplyLink) activeFilters.push({ id: "applyLink", label: "Has apply link", onRemove: () => setHasApplyLink(false) })

  const toggles: QuickFilter[] = [
    { id: "closing", label: "Closing soon", active: closingSoon, onToggle: () => setClosingSoon((value) => !value) },
    { id: "applyLink", label: "Direct apply link", active: hasApplyLink, onToggle: () => setHasApplyLink((value) => !value) },
  ]

  // State and district pages: the location controls move between those pages
  // (keeping sort and the other filters) instead of filtering in place.
  const goTo = (path: string) => router.push(`${path}${typeof window !== "undefined" ? window.location.search : ""}`)
  const stateOptions = [{ value: "", label: "All states" }, ...states.filter((s) => s.slug).map((s) => ({ value: s.slug as string, label: s.name }))]
  const stateValue = preset ? preset.eligibleState : stateSlug
  const changeState = preset ? (slug: string) => goTo(slug ? statePagePath(slug) : "/jobs/states") : setStateSlug
  const changeDistrict = preset
    ? (slug: string) => goTo(slug ? districtPagePath(preset.eligibleState, slug) : statePagePath(preset.eligibleState))
    : setDistrictSlug

  const controls: FilterControl[] = [
    {
      kind: "searchable",
      id: "district",
      label: "District",
      allLabel: !stateValue ? "Choose a state first" : districtsLoading ? "Loading districts" : "All districts",
      searchPlaceholder: "Search districts",
      // Only the districts of the chosen state.
      options: districts.map((d) => ({ id: d.slug, name: d.name })),
      value: preset ? preset.eligibleDistrict ?? "" : districtSlug,
      onChange: changeDistrict,
      disabled: !stateValue,
    },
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
    { kind: "select", id: "status", label: "Status", value: selectedStatus, options: STATUS_OPTIONS, onChange: setSelectedStatus },
    {
      kind: "text",
      id: "qualification",
      label: "Qualification",
      placeholder: "Graduate, B.Tech",
      value: qualification,
      onChange: setQualification,
    },
    { kind: "number", id: "minVacancies", label: "Minimum vacancies", placeholder: "100", min: 0, value: minVacancies, onChange: setMinVacancies },
    { kind: "dateRange", id: "lastDate", label: "Last date", from: lastDateFrom, to: lastDateTo, onChange: (from, to) => { setLastDateFrom(from); setLastDateTo(to) } },
    { kind: "select", id: "postedWithin", label: "Posted", value: postedWithin, options: POSTED_OPTIONS, onChange: setPostedWithin },
  ]

  const loadingFirst = loading && jobs.length === 0
  const filtered = activeFilters.length > 0 || Boolean(!preset && level)

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className={preset ? "cj-container pb-12 pt-4" : "cj-container pb-16 pt-6 sm:pt-10"}>
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="cj-title text-foreground">{preset?.heading ?? "Government jobs"}</h1>
            <p className="mt-1 max-w-2xl text-muted-foreground">{preset?.intro ?? "Central, state and district vacancies in one list."}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            <Link prefetch={false} href="/applications" className="cj-btn cj-btn-outline !px-4">
              <ClipboardCheck className="h-4 w-4" aria-hidden />
              My applications
            </Link>
            <BeforeYouApply>
              <button type="button" className="cj-btn cj-btn-outline !px-4">
                <ListChecks className="h-4 w-4" aria-hidden />
                Before you apply
              </button>
            </BeforeYouApply>
          </div>
        </header>

        <div className={preset ? "mt-5" : "mt-5 grid gap-3 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center"}>
          {!preset && (
            <div role="group" aria-label="Job level" className="cj-scroll -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <div className="cj-tabs">
                {LEVELS.map((l) => (
                  <button key={l.value} type="button" aria-pressed={level === l.value} onClick={() => setLevel(l.value)} className="cj-tab">
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <ListSearchBar search={search} onSearchChange={setSearch} placeholder="Job, department or exam">
            <LocationSelect label="State or union territory" value={stateValue} options={stateOptions} onChange={changeState} />
          </ListSearchBar>
        </div>

        <div className="mt-3">
          <ListFilterBar
            controls={controls}
            barIds={["district", "category", "status", "postedWithin"]}
            toggles={toggles}
            activeCount={activeFilters.length}
            total={total}
            onClear={clearFilters}
          />
          <ActiveFilters filters={activeFilters} onClearAll={clearFilters} />
        </div>

        {!preset && (
          <nav aria-label="Jobs by state" className="cj-scroll -mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <span className="shrink-0 text-sm text-muted-foreground">Jobs by state</span>
            {POPULAR_STATES.map((s) => (
              <Link prefetch={false} key={s.slug} href={statePagePath(s.slug)} className="cj-chip shrink-0">
                {s.name}
              </Link>
            ))}
            <Link prefetch={false} href="/jobs/states" className="cj-link min-h-9 shrink-0 px-2">
              All states
            </Link>
          </nav>
        )}

        <div className="mb-3 mt-4 flex items-center justify-between gap-3 sm:mt-6">
          <p className="flex items-center gap-2 text-muted-foreground" role="status">
            {loadingFirst ? (
              "Loading jobs"
            ) : (
              <span>
                <span className="font-semibold tabular-nums text-foreground">{total.toLocaleString("en-IN")}</span> {total === 1 ? "job" : "jobs"}
              </span>
            )}
            {refreshing && <Loader2 className="h-4 w-4 animate-spin" aria-label="Updating" />}
          </p>
          <PillSelect compact control={{ kind: "select", id: "sort", label: "Sort by", value: sort, options: SORT_OPTIONS, onChange: setSort }} />
        </div>

        {loadingFirst ? (
          <div className="grid gap-3 md:max-xl:grid-cols-2 xl:w-5/12">
            {Array.from({ length: 6 }).map((_, i) => (
              <PrivateJobRowSkeleton key={i} />
            ))}
          </div>
        ) : error && jobs.length === 0 ? (
          <ListMessage icon={TriangleAlert} title="We couldn't load the jobs" text={error}>
            <button type="button" onClick={retry} className="cj-btn cj-btn-primary">
              Try again
            </button>
          </ListMessage>
        ) : visibleJobs.length === 0 ? (
          <ListMessage
            icon={SearchX}
            title="No jobs match"
            text={filtered ? "Try removing a filter or searching for something broader." : "There is nothing here right now. Please check again later."}
          >
            {filtered ? (
              <button type="button" onClick={clearFilters} className="cj-btn cj-btn-primary">
                Clear filters
              </button>
            ) : preset ? (
              <Link prefetch={false} href="/jobs" className="cj-btn cj-btn-primary">
                See all government jobs
              </Link>
            ) : null}
          </ListMessage>
        ) : (
          <div className={splitView ? "grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-5" : undefined}>
            <div className="min-w-0">
              <ul className="grid gap-3 md:max-xl:grid-cols-2" aria-label="Government jobs">
                <InlineAds>
                  {visibleJobs.map((job) => (
                    <li key={job.id} id={rowId(job)} className="min-w-0 scroll-mt-24">
                      <GovJobRow job={job} nowMs={nowMs} selected={selectedJob?.id === job.id} onSelect={selectJob} compact={splitView} />
                    </li>
                  ))}
                </InlineAds>
              </ul>
              {/* The shared footer keeps square buttons on other pages; round them here. */}
              <div className="[&_button]:rounded-full [&_button]:border">
                <InfiniteListFooter
                  sentinelRef={sentinelRef}
                  hasMore={hasMore}
                  loadingMore={loadingMore}
                  loadMoreError={loadMoreError}
                  onLoadMore={loadMore}
                  onRetry={loadMore}
                  loadedCount={visibleJobs.length}
                  total={total}
                  label={total === 1 ? "job" : "jobs"}
                />
              </div>
            </div>
            {splitView && selectedJob && <GovJobPreview key={selectedJob.id} job={selectedJob} nowMs={nowMs} />}
          </div>
        )}
      </div>
    </div>
  )
}
