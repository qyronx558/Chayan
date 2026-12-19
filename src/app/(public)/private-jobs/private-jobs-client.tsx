"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ClipboardCheck, Loader2, Plus, SearchX, ShieldCheck, TriangleAlert } from "lucide-react"
import { filterValidItems } from "@/lib/card-helpers"
import { InlineAds } from "@/components/ads/InlineAds"
import { PrivateJobPreview } from "@/components/private/PrivateJobPreview"
import { PrivateJobRow, PrivateJobRowSkeleton } from "@/components/private/PrivateJobRow"
import { ActiveFilters, ListFilterBar, ListSearchBar, LocationField, PillSelect } from "@/components/listing/ListFilters"
import { ListMessage } from "@/components/listing/ListMessage"
import { HiringNow, useHighlights } from "@/components/private/PrivateJobsDiscover"
import { TrustGuide } from "@/components/private/trust"
import { JOB_TYPE_LABEL, WORK_MODE_LABEL, type ListJob } from "@/components/private/job-list-utils"
import { useAppliedJobs } from "@/lib/private-jobs/applied-store"
import type { ActiveFilterChip, FilterControl, FilterOption, QuickFilter } from "@/components/listing/types"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useInfiniteListing } from "@/hooks/useInfiniteListing"
import { useListingQuerySync } from "@/hooks/useListingQuerySync"
import { useSplitList } from "@/hooks/useSplitList"
import { countryName } from "@/lib/private-jobs/geo"
import { InfiniteListFooter } from "@/components/ui/infinite-list-footer"

interface Company {
  id: string
  name: string
  logo?: string | null
  verifiedStatus?: string
}

/** List rows carry everything the preview pane needs, so selecting a job costs no request. */
type PrivateJobData = ListJob

const rowId = (job: PrivateJobData) => `pj-${job.id}`

interface PrivateFilters {
  companies: Company[]
  locations: string[]
  countries: { code: string; name: string; count: number }[]
  types: string[]
  remotes: string[]
  skills: string[]
  categories: string[]
}

interface PrivateJobsPreset {
  remote?: string
  fresher?: string
  walkin?: string
}

/** The four views. Each is its own page, so it can be linked to and found in search. */
const VIEWS = [
  { href: "/private-jobs", label: "All", title: "Private jobs" },
  { href: "/private-jobs/remote", label: "Remote", title: "Remote jobs" },
  { href: "/private-jobs/freshers", label: "Freshers", title: "Jobs for freshers" },
  { href: "/private-jobs/walkins", label: "Walk-ins", title: "Walk-in interviews" },
] as const

const SORT_OPTIONS = [
  { value: "new", label: "Newest" },
  { value: "trust", label: "Highest trust" },
  { value: "salary", label: "Highest pay" },
  { value: "trending", label: "Trending" },
]

const REMOTE_OPTIONS = [
  { value: "", label: "All modes" },
  { value: "REMOTE", label: "Remote" },
  { value: "HYBRID", label: "Hybrid" },
  { value: "ONSITE", label: "On-site" },
]

const EXPERIENCE_OPTIONS = [
  { value: "", label: "Any experience" },
  { value: "0", label: "Fresher (0 yrs)" },
  { value: "1", label: "1+ years" },
  { value: "2", label: "2+ years" },
  { value: "3", label: "3+ years" },
  { value: "5", label: "5+ years" },
]

const SALARY_STEPS = ["300000", "600000", "1000000", "1500000", "2500000"]
const salaryLabel = (amount: string) => `₹${+(Number(amount) / 100_000).toFixed(1)} LPA and above`

/** Score from which a job counts as trusted (see TrustGuide). */
const TRUSTED_SCORE = "50"

const POSTED_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "1", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
]

const STATUS_OPTIONS = [
  { value: "", label: "Open jobs" },
  { value: "EXPIRED", label: "Closed jobs" },
  { value: "all", label: "Open and closed" },
]

export function PrivateJobsClient({ preset = {} }: { preset?: PrivateJobsPreset }) {
  const searchParams = useSearchParams()

  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") ?? "")
  const [typeFilter, setTypeFilter] = useState(searchParams.get("type") ?? "")
  const [companyFilter, setCompanyFilter] = useState(searchParams.get("companyId") ?? "")
  const [locationFilter, setLocationFilter] = useState(searchParams.get("location") ?? "")
  const [countryFilter, setCountryFilter] = useState(searchParams.get("country") ?? "")
  const [cityFilter, setCityFilter] = useState(searchParams.get("city") ?? "")
  const [cityOptionsData, setCityOptionsData] = useState<{ country: string; cities: { name: string; count: number }[] }>({ country: "", cities: [] })
  // Country first, then a city of that country: a new country clears the city.
  const changeCountry = (value: string) => {
    setCountryFilter(value)
    setCityFilter("")
  }
  const [remoteFilter, setRemoteFilter] = useState(preset.remote ?? searchParams.get("remote") ?? "")
  const [skillFilter, setSkillFilter] = useState(searchParams.get("skill") ?? "")
  const [expFilter, setExpFilter] = useState(searchParams.get("exp") ?? "")
  const [minSalary, setMinSalary] = useState(searchParams.get("minSalary") ?? "")
  const [minVacancies, setMinVacancies] = useState(searchParams.get("minVacancies") ?? "")
  const [qualification, setQualification] = useState(searchParams.get("qualification") ?? "")
  const [postedWithin, setPostedWithin] = useState(searchParams.get("postedWithin") ?? "")
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") ?? "")
  const [minTrust, setMinTrust] = useState(searchParams.get("minTrust") ?? "")
  const [sort, setSort] = useState(searchParams.get("sort") ?? "new")
  const [nowMs] = useState(() => Date.now())
  const [fresherOnly, setFresherOnly] = useState(
    searchParams.get("fresher") === "1" || preset.fresher === "1"
  )
  const [walkinOnly, setWalkinOnly] = useState(
    searchParams.get("walkin") === "1" || preset.walkin === "1"
  )

  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const debouncedLocation = useDebouncedValue(locationFilter.trim(), 300)
  const debouncedQualification = useDebouncedValue(qualification.trim(), 300)

  const [filterData, setFilterData] = useState<PrivateFilters>({
    companies: [],
    locations: [],
    countries: [],
    types: [],
    remotes: [],
    skills: [],
    categories: [],
  })

  useEffect(() => {
    fetch("/api/private-jobs/filters")
      .then((response) => response.json())
      .then((json) => {
        if (json.success) {
          setFilterData({
            companies: json.data.companies ?? [],
            locations: json.data.locations ?? [],
            countries: json.data.countries ?? [],
            types: json.data.types ?? [],
            remotes: json.data.remotes ?? [],
            skills: json.data.skills ?? [],
            categories: json.data.categories ?? [],
          })
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!countryFilter) return
    let cancelled = false
    fetch(`/api/private-jobs/cities?country=${encodeURIComponent(countryFilter)}`)
      .then((response) => response.json())
      .then((json) => {
        if (!cancelled && json.success) setCityOptionsData({ country: countryFilter, cities: json.data ?? [] })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [countryFilter])

  const params = useMemo(
    () => ({
      search: debouncedSearch,
      category: categoryFilter,
      type: typeFilter,
      companyId: companyFilter,
      location: debouncedLocation,
      country: countryFilter,
      city: cityFilter,
      remote: remoteFilter,
      skill: skillFilter,
      exp: expFilter,
      minSalary: minSalary ? Number(minSalary) : "",
      minVacancies: minVacancies ? Number(minVacancies) : "",
      qualification: debouncedQualification,
      postedWithin,
      status: statusFilter,
      minTrust,
      fresher: fresherOnly ? "1" : "",
      walkin: walkinOnly ? "1" : "",
      sort,
    }),
    [
      debouncedSearch,
      categoryFilter,
      typeFilter,
      companyFilter,
      debouncedLocation,
      countryFilter,
      cityFilter,
      remoteFilter,
      skillFilter,
      expFilter,
      minSalary,
      minVacancies,
      debouncedQualification,
      postedWithin,
      statusFilter,
      minTrust,
      fresherOnly,
      walkinOnly,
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
  } = useInfiniteListing<PrivateJobData>({ endpoint: "/api/private-jobs", params })

  const visibleJobs = useMemo(() => filterValidItems(jobs), [jobs])
  // Desktop split view: the selected job lives in ?job= so it survives refresh and can be shared.
  const { splitView, selected: selectedJob, select: selectJob, selectedSlug } = useSplitList(visibleJobs, searchParams.get("job") ?? "", rowId)

  // What the address bar carries. A view's own filter is already in its path.
  const query: Record<string, string> = {
    search: debouncedSearch,
    category: categoryFilter,
    type: typeFilter,
    companyId: companyFilter,
    location: debouncedLocation,
    country: countryFilter,
    city: cityFilter,
    remote: preset.remote ? "" : remoteFilter,
    skill: skillFilter,
    exp: expFilter,
    minSalary,
    minVacancies,
    qualification: debouncedQualification,
    postedWithin,
    status: statusFilter,
    minTrust,
    fresher: fresherOnly && !preset.fresher ? "1" : "",
    walkin: walkinOnly && !preset.walkin ? "1" : "",
    sort: sort === "new" ? "" : sort,
  }
  useListingQuerySync({ ...query, job: selectedSlug })

  /** Switching view keeps the search and the other filters. */
  const viewHref = (href: string) => {
    const kept = Object.entries(query).filter(([key, value]) => value && !["remote", "fresher", "walkin"].includes(key))
    const qs = new URLSearchParams(kept).toString()
    return qs ? `${href}?${qs}` : href
  }

  const clearFilters = () => {
    setSearch("")
    setCategoryFilter("")
    setTypeFilter("")
    setCompanyFilter("")
    setLocationFilter("")
    changeCountry("")
    setRemoteFilter(preset.remote ?? "")
    setSkillFilter("")
    setExpFilter("")
    setMinSalary("")
    setMinVacancies("")
    setQualification("")
    setPostedWithin("")
    setStatusFilter("")
    setMinTrust("")
    setFresherOnly(preset.fresher === "1")
    setWalkinOnly(preset.walkin === "1")
  }

  const companyOptions: FilterOption[] = filterData.companies.map((company) => ({ id: company.id, name: company.name }))
  const countryOptions: FilterOption[] = filterData.countries.map((c) => ({ id: c.code, name: `${c.name} (${c.count.toLocaleString("en-IN")})` }))
  const cityOptions: FilterOption[] =
    countryFilter && cityOptionsData.country === countryFilter
      ? cityOptionsData.cities.map((c) => ({ id: c.name, name: `${c.name} (${c.count.toLocaleString("en-IN")})` }))
      : []
  if (cityFilter && !cityOptions.some((o) => o.id === cityFilter)) cityOptions.unshift({ id: cityFilter, name: cityFilter })
  const countryLabel = filterData.countries.find((c) => c.code === countryFilter)?.name ?? countryName(countryFilter)
  const skillOptions: FilterOption[] = filterData.skills.map((skill) => ({ id: skill, name: skill }))

  const typeOptions = [
    { value: "", label: "All types" },
    ...filterData.types.map((type) => ({ value: type, label: JOB_TYPE_LABEL[type] ?? type })),
  ]

  const remoteOptions = [
    ...REMOTE_OPTIONS,
    ...filterData.remotes
      .filter((remote) => !["REMOTE", "HYBRID", "ONSITE"].includes(remote))
      .map((remote) => ({ value: remote, label: remote })),
  ]

  const salaryOptions = [
    { value: "", label: "Any salary" },
    // Keeps an amount that came in from a shared link selectable.
    ...(minSalary && !SALARY_STEPS.includes(minSalary) ? [minSalary, ...SALARY_STEPS] : SALARY_STEPS).map((value) => ({ value, label: salaryLabel(value) })),
  ]
  const categoryOptions = [{ value: "", label: "All categories" }, ...filterData.categories.map((name) => ({ value: name, label: name }))]

  const companyName = filterData.companies.find((company) => company.id === companyFilter)?.name
  const labelOf = (options: { value: string; label: string }[], value: string) => options.find((o) => o.value === value)?.label ?? value

  const activeFilters: ActiveFilterChip[] = []
  const addActive = (id: string, label: string, onRemove: () => void) => activeFilters.push({ id, label, onRemove })
  if (debouncedSearch) addActive("search", `“${debouncedSearch}”`, () => setSearch(""))
  if (debouncedLocation) addActive("location", debouncedLocation, () => setLocationFilter(""))
  if (categoryFilter) addActive("category", categoryFilter, () => setCategoryFilter(""))
  if (companyFilter) addActive("company", companyName ?? "Selected company", () => setCompanyFilter(""))
  if (countryFilter) addActive("country", countryLabel, () => changeCountry(""))
  if (cityFilter) addActive("city", cityFilter, () => setCityFilter(""))
  if (typeFilter) addActive("type", JOB_TYPE_LABEL[typeFilter] ?? typeFilter, () => setTypeFilter(""))
  if (remoteFilter && !preset.remote) addActive("remote", WORK_MODE_LABEL[remoteFilter] ?? remoteFilter, () => setRemoteFilter(""))
  if (skillFilter) addActive("skill", skillFilter, () => setSkillFilter(""))
  if (expFilter) addActive("exp", labelOf(EXPERIENCE_OPTIONS, expFilter), () => setExpFilter(""))
  if (minSalary) addActive("salary", salaryLabel(minSalary), () => setMinSalary(""))
  if (minVacancies) addActive("vacancies", `${minVacancies} or more openings`, () => setMinVacancies(""))
  if (debouncedQualification) addActive("qualification", debouncedQualification, () => setQualification(""))
  if (postedWithin) addActive("posted", `Posted: ${labelOf(POSTED_OPTIONS, postedWithin).toLowerCase()}`, () => setPostedWithin(""))
  if (statusFilter) addActive("status", labelOf(STATUS_OPTIONS, statusFilter), () => setStatusFilter(""))
  if (minTrust) addActive("trust", `Trust ${minTrust} or more`, () => setMinTrust(""))
  if (fresherOnly && !preset.fresher) addActive("fresher", "Freshers welcome", () => setFresherOnly(false))
  if (walkinOnly && !preset.walkin) addActive("walkin", "Walk-in interview", () => setWalkinOnly(false))

  const toggles: QuickFilter[] = [
    { id: "trusted", label: "Trusted jobs", active: minTrust === TRUSTED_SCORE, onToggle: () => setMinTrust((value) => (value === TRUSTED_SCORE ? "" : TRUSTED_SCORE)) },
    ...(preset.fresher ? [] : [{ id: "fresher", label: "Freshers welcome", active: fresherOnly, onToggle: () => setFresherOnly((value) => !value) }]),
    ...(preset.walkin ? [] : [{ id: "walkin", label: "Walk-in interview", active: walkinOnly, onToggle: () => setWalkinOnly((value) => !value) }]),
  ]

  const controls: FilterControl[] = [
    { kind: "select", id: "exp", label: "Experience", value: expFilter, options: EXPERIENCE_OPTIONS, onChange: setExpFilter },
    { kind: "select", id: "minSalary", label: "Salary", value: minSalary, options: salaryOptions, onChange: setMinSalary },
    { kind: "select", id: "type", label: "Job type", value: typeFilter, options: typeOptions, onChange: setTypeFilter },
    ...(preset.remote ? [] : [{ kind: "select" as const, id: "remote", label: "Work mode", value: remoteFilter, options: remoteOptions, onChange: setRemoteFilter }]),
    { kind: "select", id: "postedWithin", label: "Date posted", value: postedWithin, options: POSTED_OPTIONS, onChange: setPostedWithin },
    { kind: "select", id: "category", label: "Category", value: categoryFilter, options: categoryOptions, onChange: setCategoryFilter },
    { kind: "searchable", id: "company", label: "Company", allLabel: "All companies", searchPlaceholder: "Search companies", options: companyOptions, value: companyFilter, onChange: setCompanyFilter },
    { kind: "searchable", id: "country", label: "Country", allLabel: "All countries", searchPlaceholder: "Search countries", options: countryOptions, value: countryFilter, onChange: changeCountry },
    { kind: "searchable", id: "city", label: "City", allLabel: countryFilter ? `All cities in ${countryLabel}` : "Choose a country first", searchPlaceholder: "Search cities", options: cityOptions, value: cityFilter, onChange: setCityFilter, disabled: !countryFilter },
    { kind: "searchable", id: "skill", label: "Skill", allLabel: "All skills", searchPlaceholder: "Search skills", options: skillOptions, value: skillFilter, onChange: setSkillFilter },
    { kind: "text", id: "qualification", label: "Qualification", placeholder: "B.Tech, MBA", value: qualification, onChange: setQualification },
    { kind: "number", id: "minVacancies", label: "Minimum openings", placeholder: "5", min: 0, value: minVacancies, onChange: setMinVacancies },
    { kind: "select", id: "status", label: "Show", value: statusFilter, options: STATUS_OPTIONS, onChange: setStatusFilter },
  ]

  const loadingFirst = loading && jobs.length === 0
  const view = VIEWS[preset.remote ? 1 : preset.fresher ? 2 : preset.walkin ? 3 : 0]
  const highlights = useHighlights()
  const viewCounts: Record<string, number | undefined> = {
    Remote: highlights?.tiles.remote,
    Freshers: highlights?.tiles.fresher,
    "Walk-ins": highlights?.tiles.walkin,
  }
  const popularSkills: QuickFilter[] = (highlights?.skills ?? []).map(({ name }) => ({
    id: name,
    label: name,
    active: skillFilter === name,
    onToggle: () => setSkillFilter((value) => (value === name ? "" : name)),
  }))

  return (
    <div className="cj-home cj-soft text-foreground">
      <div className="cj-container pb-16 pt-6 sm:pt-10">
        <PageHeader title={view.title} />

        <div className="mt-5 grid gap-3 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center">
          <nav aria-label="Job views" className="cj-scroll -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="cj-tabs">
              {VIEWS.map((v) => {
                const count = viewCounts[v.label]
                return (
                  <Link key={v.href} href={viewHref(v.href)} aria-current={v === view ? "page" : undefined} className="cj-tab">
                    {v.label}
                    {count ? <span className="tabular-nums opacity-70 max-sm:hidden">{count.toLocaleString("en-IN")}</span> : null}
                  </Link>
                )
              })}
            </div>
          </nav>

          <ListSearchBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Job title, company or skill"
          >
            <LocationField value={locationFilter} onChange={setLocationFilter} suggestions={filterData.locations} />
          </ListSearchBar>
        </div>
        <div className="mt-3">
          <ListFilterBar
            controls={controls}
            barIds={["exp", "minSalary", "type", "remote", "postedWithin"]}
            toggles={toggles}
            popular={{ title: "Popular skills", items: popularSkills }}
            activeCount={activeFilters.length}
            total={total}
            onClear={clearFilters}
          />
          <ActiveFilters filters={activeFilters} onClearAll={clearFilters} />
        </div>

        <HiringNow
          companies={highlights?.companies ?? []}
          selectedId={companyFilter}
          onPick={(id) => setCompanyFilter((value) => (value === id ? "" : id))}
        />

        <div className="mb-3 mt-4 flex items-center sm:mt-6 justify-between gap-3">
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
            text={activeFilters.length ? "Try removing a filter or searching for something broader." : "There is nothing here right now. Please check again later."}
          >
            {activeFilters.length ? (
              <button type="button" onClick={clearFilters} className="cj-btn cj-btn-primary">
                Clear filters
              </button>
            ) : view.href !== "/private-jobs" ? (
              <Link href="/private-jobs" className="cj-btn cj-btn-primary">
                See all private jobs
              </Link>
            ) : null}
          </ListMessage>
        ) : (
          <div className={splitView ? "grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-5" : undefined}>
            <div className="min-w-0">
              <ul className="grid gap-3 md:max-xl:grid-cols-2" aria-label="Private jobs">
                <InlineAds>
                  {visibleJobs.map((job) => (
                    <li key={job.id} id={rowId(job)} className="min-w-0 scroll-mt-24">
                      <PrivateJobRow job={job} nowMs={nowMs} selected={selectedJob?.id === job.id} onSelect={selectJob} />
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
            {splitView && selectedJob && <PrivateJobPreview key={selectedJob.id} job={selectedJob} nowMs={nowMs} />}
          </div>
        )}
      </div>
    </div>
  )
}

function PageHeader({ title }: { title: string }) {
  const applied = useAppliedJobs()
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="cj-title text-foreground">{title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0 text-ap-good" aria-hidden />
          Every job has a trust check.
          <TrustGuide>
            <button
              type="button"
              className="inline-flex min-h-9 items-center font-semibold text-foreground underline decoration-[var(--cj-border-strong)] underline-offset-4 hover:decoration-current"
            >
              How it works
            </button>
          </TrustGuide>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Link href="/private-applications" className="cj-btn cj-btn-outline !px-4">
          <ClipboardCheck className="h-4 w-4" aria-hidden />
          My applications
          {applied.size > 0 && <span className="cj-badge !h-5 !px-2">{applied.size}</span>}
        </Link>
        <Link href="/private-jobs/refer" className="cj-btn cj-btn-outline !px-4">
          <Plus className="h-4 w-4" aria-hidden />
          Refer a job
        </Link>
      </div>
    </header>
  )
}
