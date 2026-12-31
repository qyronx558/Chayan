/* eslint-disable @next/next/no-img-element */
"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { Globe2, Minus, Pause, Play, Plus } from "lucide-react"
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion"
import type { Cluster } from "@/lib/job-map/cluster"
import type { MapMode, MapPlace } from "@/lib/job-map/types"
import { INDIA_VIEW, WORLD_VIEW, zoomView, type GlobeView, type ScreenPoint } from "@/lib/job-map/view"
import { cn } from "@/lib/utils"
import type { GlobeControls } from "./GlobeCanvas"
import { PlaceCard } from "./PlaceCard"
import { openJobs } from "./shared"
import { TopPlaces } from "./TopPlaces"
import { useGlobeStart } from "./useGlobeStart"
import { useJobMap } from "./useJobMap"
import { useKeyboardZoom } from "./useKeyboardZoom"

const GlobeCanvas = dynamic(() => import("./GlobeCanvas"), { ssr: false })

const NO_PLACES: MapPlace[] = []

type Phase = "still" | "loading" | "running" | "unavailable"
type Area = "world" | "india"

const AREA_VIEWS: Record<Area, GlobeView> = { world: WORLD_VIEW, india: INDIA_VIEW }

const MODES: { key: MapMode; label: string }[] = [
  { key: "private", label: "Private" },
  { key: "government", label: "Government" },
]
const AREAS: { key: Area; label: string }[] = [
  { key: "world", label: "World" },
  { key: "india", label: "India" },
]

function supports3D(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"))
  } catch {
    return false
  }
}

function Tabs<Key extends string>({ label, tabs, value, onChange }: { label: string; tabs: { key: Key; label: string }[]; value: Key; onChange: (key: Key) => void }) {
  return (
    <div role="group" aria-label={label} className="cj-tabs">
      {tabs.map((tab) => (
        <button key={tab.key} type="button" aria-pressed={tab.key === value} onClick={() => onChange(tab.key)} className="cj-tab max-sm:px-3">
          {tab.label}
        </button>
      ))}
    </div>
  )
}

/** Open jobs on a 3D Earth. A still picture stands in until 3D is wanted, and stays when 3D can't run. */
export function JobGlobe() {
  const [phase, setPhase] = useState<Phase>("still")
  const [mode, setMode] = useState<MapMode>("private")
  const [area, setArea] = useState<Area>("world")
  const [selected, setSelected] = useState<Cluster | null>(null)
  const [hovered, setHovered] = useState<{ cluster: Cluster; at: ScreenPoint } | null>(null)
  const [isSpinning, setIsSpinning] = useState(true)
  const prefersLessMotion = usePrefersReducedMotion()
  const controls = useRef<GlobeControls>(null)
  const globeRef = useRef<HTMLDivElement>(null)
  const jobMap = useJobMap(phase !== "still")

  const start = useCallback(() => setPhase((current) => (current !== "still" ? current : supports3D() ? "loading" : "unavailable")), [])
  useGlobeStart(start)

  const places = jobMap.places?.[mode] ?? NO_PLACES
  const topPlaces = useMemo(
    () => (area === "india" && mode === "private" ? places.filter((place) => place.area === "India") : places),
    [places, area, mode]
  )
  const is3D = phase === "loading" || phase === "running"

  const showArea = (next: Area) => {
    start()
    setArea(next)
    setSelected(null)
    setIsSpinning(false)
    controls.current?.flyTo(AREA_VIEWS[next])
  }
  const showMode = (next: MapMode) => {
    setMode(next)
    showArea(next === "government" ? "india" : "world")
  }
  const zoom = (direction: "in" | "out") => {
    setIsSpinning(false)
    setSelected(null)
    controls.current?.zoom(direction)
  }
  useKeyboardZoom(globeRef, phase === "running", zoom)
  const zoomTo = (cluster: Cluster) => {
    setSelected(null)
    controls.current?.flyTo(zoomView(zoomView({ lat: cluster.lat, lon: cluster.lon, distance: INDIA_VIEW.distance }, "in"), "in"))
  }

  return (
    <div className="mx-auto w-full max-w-md lg:max-w-[29rem]" data-job-globe={phase}>
      <div ref={globeRef} className="relative mx-auto aspect-square w-full max-sm:max-w-[21rem]">
        <img
          src="/globe/still-v1.webp"
          alt=""
          width={720}
          height={720}
          className={cn("absolute inset-0 h-full w-full transition-opacity duration-500", phase === "running" && "opacity-0")}
        />
        {is3D && (
          <GlobeCanvas
            controls={controls}
            places={places}
            selected={selected}
            isSpinning={isSpinning && !hovered}
            animate={!prefersLessMotion}
            onReady={() => {
              setPhase("running")
              if (area !== "world") controls.current?.flyTo(AREA_VIEWS[area])
            }}
            onFail={() => setPhase("unavailable")}
            onSelect={setSelected}
            onHover={(cluster, at) => setHovered(cluster && at ? { cluster, at } : null)}
            onInteract={() => setIsSpinning(false)}
          />
        )}
        {hovered && !selected && (
          <p
            aria-hidden
            className="cj-badge pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+1.25rem)] border text-foreground"
            style={{ left: hovered.at.x, top: hovered.at.y }}
          >
            {hovered.cluster.places[0].name} · {openJobs(hovered.cluster.count)}
          </p>
        )}
        {phase === "still" && (
          <button type="button" onClick={start} className="cj-btn cj-btn-outline absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <Globe2 className="h-4 w-4" aria-hidden />
            Explore the jobs map
          </button>
        )}
        {phase === "running" && !selected && (
          <div className="absolute bottom-0 right-0 flex flex-col gap-1.5">
            {!prefersLessMotion && (
              <button type="button" onClick={() => setIsSpinning(!isSpinning)} aria-label={isSpinning ? "Pause turning" : "Turn the globe"} className="cj-icon-btn border bg-[var(--cj-surface)]">
                {isSpinning ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
              </button>
            )}
            <button type="button" onClick={() => zoom("in")} aria-label="Zoom in" className="cj-icon-btn border bg-[var(--cj-surface)]">
              <Plus className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={() => zoom("out")} aria-label="Zoom out" className="cj-icon-btn border bg-[var(--cj-surface)]">
              <Minus className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        {selected && <PlaceCard cluster={selected} onClose={() => setSelected(null)} onZoom={() => zoomTo(selected)} />}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Tabs label="Kind of jobs" tabs={MODES} value={mode} onChange={showMode} />
        {mode === "private" && <Tabs label="Area" tabs={AREAS} value={area} onChange={showArea} />}
      </div>
      {jobMap.status === "failed" && (
        <p role="status" className="cj-small mt-3 text-center text-muted-foreground">
          We couldn&apos;t load the job counts.{" "}
          <button type="button" onClick={jobMap.retry} className="cj-link">
            Try again
          </button>
        </p>
      )}
      <TopPlaces places={jobMap.places ? topPlaces : null} mode={mode} />
      <p className="mt-3 text-center text-xs text-muted-foreground">
        Pinch<span className="hidden lg:inline"> or scroll</span> with two fingers on the globe to zoom.
        <br />
        Earth: NASA Blue Marble. Places:{" "}
        <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          GeoNames
        </a>
        .
      </p>
      <p aria-live="polite" className="sr-only">
        {selected ? `${selected.places[0].name}: ${openJobs(selected.count)}` : ""}
      </p>
    </div>
  )
}
