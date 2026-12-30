"use client"

import { useEffect, useRef, useState } from "react"
import { Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react"
import { sceneAt, type Scene } from "@/lib/tools/dowry-film"
import "@/components/tools/dowry/film.css"

/** Plays the film once, with captions under the picture, then calls onEnd. */
export function DowryFilm({ scenes, onEnd }: { scenes: Scene[]; onEnd: () => void }) {
  const [elapsed, setElapsed] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const scene = sceneAt(scenes, elapsed) ?? scenes[scenes.length - 1]
  const total = scenes.reduce((sum, { seconds }) => sum + seconds, 0)

  // A browser may refuse to start a video with sound. The Play button then starts it.
  const play = () => videoRef.current?.play().catch(() => setIsPaused(true))

  useEffect(() => {
    boxRef.current?.focus({ preventScroll: true })
    boxRef.current?.scrollIntoView({ block: "center" })
    const video = videoRef.current
    play()
    const pauseWhenHidden = () => document.hidden && video?.pause()
    document.addEventListener("visibilitychange", pauseWhenHidden)
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden)
  }, [])

  return (
    <div ref={boxRef} tabIndex={-1} role="region" aria-label="Short film" className="film">
      <video
        ref={videoRef}
        src="/film/dowry-film.mp4"
        poster="/film/dowry-film.jpg"
        className="aspect-video w-full object-cover"
        width={854}
        height={480}
        preload="auto"
        playsInline
        disablePictureInPicture
        muted={isMuted}
        aria-hidden
        tabIndex={-1}
        onPlay={() => setIsPaused(false)}
        onPause={() => setIsPaused(true)}
        onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)}
        onEnded={onEnd}
        onError={() => setHasFailed(true)}
      />
      <div className="h-1 bg-white/20" aria-hidden>
        <div className="h-full bg-white" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} />
      </div>
      <p aria-live="polite" className="min-h-[7.25rem] px-5 pt-4 text-lg font-semibold leading-snug sm:min-h-[5.5rem] sm:text-xl">
        {hasFailed ? (
          "The film could not load. Press Skip to see the prediction."
        ) : (
          <>
            {scene.speaker && <span className="block text-sm font-medium text-white/75">{scene.speaker}</span>}
            {scene.line}
          </>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
        {!hasFailed && (
          <>
            <button type="button" className="film-button" onClick={() => (isPaused ? play() : videoRef.current?.pause())}>
              {isPaused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
              {isPaused ? "Play" : "Pause"}
            </button>
            <button type="button" className="film-button" onClick={() => setIsMuted(!isMuted)}>
              {isMuted ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
              {isMuted ? "Sound on" : "Mute"}
            </button>
          </>
        )}
        <button type="button" className="film-button ml-auto" onClick={onEnd}>
          <SkipForward className="h-4 w-4" aria-hidden />
          Skip
        </button>
      </div>
    </div>
  )
}
