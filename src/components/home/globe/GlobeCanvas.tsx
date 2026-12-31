"use client"

import { useEffect, useImperativeHandle, useRef, type Ref } from "react"
import type { Cluster } from "@/lib/job-map/cluster"
import type { MapPlace } from "@/lib/job-map/types"
import { WORLD_VIEW, type GlobeView, type ScreenPoint } from "@/lib/job-map/view"
import { GlobeScene } from "./scene"

export interface GlobeControls {
  flyTo: (view: GlobeView) => void
  zoom: (direction: "in" | "out") => void
}

interface GlobeCanvasProps {
  controls: Ref<GlobeControls>
  places: MapPlace[]
  selected: Cluster | null
  isSpinning: boolean
  /** False when the visitor asked their device for less motion. */
  animate: boolean
  onReady: () => void
  onFail: () => void
  onSelect: (cluster: Cluster | null) => void
  onHover: (cluster: Cluster | null, at: ScreenPoint | null) => void
  onInteract: () => void
}

export default function GlobeCanvas({ controls, places, selected, isSpinning, animate, ...events }: GlobeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<GlobeScene | null>(null)
  const eventsRef = useRef(events)
  useEffect(() => {
    eventsRef.current = events
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let scene: GlobeScene
    try {
      scene = new GlobeScene(canvas, WORLD_VIEW, animate, {
        onReady: () => eventsRef.current.onReady(),
        onFail: () => eventsRef.current.onFail(),
        onSelect: (cluster) => eventsRef.current.onSelect(cluster),
        onHover: (cluster, at) => eventsRef.current.onHover(cluster, at),
        onInteract: () => eventsRef.current.onInteract(),
      })
    } catch {
      // The browser refused to start 3D, for example because its graphics driver is blocked.
      eventsRef.current.onFail()
      return
    }
    sceneRef.current = scene
    const observer = new ResizeObserver(([entry]) => scene.resize(entry.contentRect.width))
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      scene.dispose()
      sceneRef.current = null
    }
  }, [animate])

  useEffect(() => sceneRef.current?.setPlaces(places), [places, animate])
  useEffect(() => sceneRef.current?.select(selected), [selected, animate])
  useEffect(() => sceneRef.current?.setSpinning(isSpinning), [isSpinning, animate])
  useImperativeHandle(controls, () => ({
    flyTo: (view) => sceneRef.current?.flyTo(view),
    zoom: (direction) => sceneRef.current?.zoom(direction),
  }), [])

  return (
    <canvas
      ref={canvasRef}
      role="application"
      tabIndex={0}
      aria-label="Globe with a dot for every place that has open jobs. Space zooms in, Shift and Space zooms out. The same places are listed below it."
      className="absolute inset-0 h-full w-full cursor-grab touch-pan-y rounded-full select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
    />
  )
}
