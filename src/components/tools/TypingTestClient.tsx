"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { z } from "zod"
import { EmptyResult, ToolButton } from "@/components/tools/fields"
import { playKey } from "@/components/tools/typing/key-sound"
import { KeyboardHeat } from "@/components/tools/typing/KeyboardHeat"
import { PastResults, pastSchema } from "@/components/tools/typing/PastResults"
import { TypingArea } from "@/components/tools/typing/TypingArea"
import { TypingResultView, type FinishedTest } from "@/components/tools/typing/TypingResult"
import { FIRST_SETTINGS, timeLabel, TypingSettings, type Settings } from "@/components/tools/typing/TypingSettings"
import { useStoredList } from "@/hooks/useStoredList"
import { useToday } from "@/hooks/useToday"
import { EXAM_TESTS, measureTyping, speedOf } from "@/lib/tools/typing"
import { accuracyOf, applyInput, countKeys, mergeKeys, placeTyped, steadiness, strokesFor, timeline, weakestKeys, type KeyCount, type Stroke } from "@/lib/tools/typing-session"
import { buildText, drill, TEXT_KINDS } from "@/lib/tools/typing-text"

const TICK_MS = 250
const KEPT_RESULTS = 20
/** Shorter than this, the speed says little, so it is not kept. */
const MIN_SECONDS = 10
/** More than anyone types in a minute, so the text never runs out. */
const KEYS_A_MINUTE = 1000

const keysSchema: z.ZodType<KeyCount[]> = z.array(z.object({ key: z.string(), right: z.number(), wrong: z.number() }))

/** Another text on every visit. The server cannot know it, so it starts with text 0. */
const visitSeed = Math.floor(Math.random() * 1000)
const noChanges = () => () => {}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`

interface Run {
  text: string
  strokes: Stroke[]
  startedAt: number | null
}
const NEW_RUN: Run = { text: "", strokes: [], startedAt: null }

/** The words to type, how long, and what the test is called. */
function planTest(settings: Settings, drillWords: string[] | null, seed: number, weakKeys: string[]) {
  const exam = settings.purpose === "exam" ? EXAM_TESTS.find((test) => test.id === settings.examId)! : null
  if (exam) return { exam, seconds: exam.minutes * 60, name: exam.label, words: buildText({ kind: "sentences", keys: exam.keys, seed }) }
  const seconds = Number(settings.seconds)
  const keys = Math.round((seconds / 60) * KEYS_A_MINUTE)
  const kind = drillWords ? "Missed words" : TEXT_KINDS.find((entry) => entry.value === settings.kind)!.label
  const words = drillWords ? drill(drillWords, keys, seed) : buildText({ kind: settings.kind, keys, seed, weakKeys, ownText: settings.ownText })
  return { exam, seconds, name: `${kind}, ${timeLabel(settings.seconds)}`, words }
}

function isTextDone(words: string[], text: string): boolean {
  const typed = placeTyped(words, text)
  return typed.length > words.length || (typed.length === words.length && typed[typed.length - 1] === words[words.length - 1])
}

export default function TypingTestClient() {
  const today = useToday()
  const firstSeed = useSyncExternalStore(noChanges, () => visitSeed, () => 0)
  const [settings, setSettings] = useState(FIRST_SETTINGS)
  const [round, setRound] = useState(0)
  const [drillWords, setDrillWords] = useState<string[] | null>(null)
  const [run, setRun] = useState(NEW_RUN)
  const [elapsed, setElapsed] = useState(0)
  const [finished, setFinished] = useState<FinishedTest | null>(null)
  const [past, savePast] = useStoredList("ChayanJobs_typingResults", pastSchema)
  const [keyRecord, saveKeyRecord] = useStoredList("ChayanJobs_typingKeys", keysSchema)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const weakKeys = useMemo(() => weakestKeys(keyRecord).map(({ key }) => key), [keyRecord])
  const plan = useMemo(() => planTest(settings, drillWords, firstSeed + round, weakKeys), [settings, drillWords, firstSeed, round, weakKeys])
  const { words, seconds: limit } = plan
  const isRunning = run.startedAt !== null

  function clearRun() {
    setRun(NEW_RUN)
    setElapsed(0)
    setFinished(null)
  }

  function startAgain(nextDrill: string[] | null = drillWords) {
    clearRun()
    setDrillWords(nextDrill)
    setRound((value) => value + 1)
    // The box may only appear after this update.
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  function change(next: Partial<Settings>) {
    setSettings({ ...settings, ...next })
    const isOnlyLook = Object.keys(next).every((key) => ["showSpeed", "showMistakes", "hasSound"].includes(key))
    if (isOnlyLook) return
    clearRun()
    setDrillWords(null)
  }

  function finish({ text, strokes }: Run, seconds: number) {
    const slices = timeline(strokes, seconds)
    const rightKeys = strokes.filter((stroke) => stroke.isRight).length
    const measured = measureTyping(words, text, seconds)
    const accuracy = accuracyOf(strokes)
    setFinished({ ...measured, exam: plan.exam, accuracy, rawSpeed: speedOf(strokes.length, seconds), steadiness: steadiness(slices), rightKeys, wrongKeys: strokes.length - rightKeys, slices })
    setRun(NEW_RUN)
    saveKeyRecord(mergeKeys(keyRecord, countKeys(strokes)))
    if (today && seconds >= MIN_SECONDS) savePast([{ day: today, test: plan.name, wpm: measured.wordsPerMinute, accuracy }, ...past].slice(0, KEPT_RESULTS))
  }

  function type(value: string) {
    const { text, added } = applyInput(run.text, value, settings.canGoBack)
    if (text === run.text) return
    const now = performance.now()
    const startedAt = run.startedAt ?? now
    const at = (now - startedAt) / 1000
    const strokes = strokesFor(words, text, added, at)
    if (settings.hasSound && strokes.length) playKey(strokes[strokes.length - 1].isRight)
    const next = { text, strokes: [...run.strokes, ...strokes], startedAt }
    if (isTextDone(words, text)) finish(next, Math.max(1, at))
    else setRun(next)
  }

  // The timer always calls the newest version, which knows the newest text.
  const tickRef = useRef(() => {})
  useEffect(() => {
    tickRef.current = () => {
      if (run.startedAt === null) return
      const seconds = (performance.now() - run.startedAt) / 1000
      if (seconds >= limit) finish(run, limit)
      else setElapsed(seconds)
    }
  })
  useEffect(() => {
    if (!isRunning) return
    const timer = setInterval(() => tickRef.current(), TICK_MS)
    return () => clearInterval(timer)
  }, [isRunning])

  const rightSoFar = run.strokes.filter((stroke) => stroke.isRight).length

  return (
    <div className="space-y-5">
      <TypingSettings settings={settings} hasKeyRecord={weakKeys.length > 0} today={today} onChange={change} />
      <section aria-label={finished ? "Result" : "Typing test"} className="space-y-4">
        {finished ? (
          <TypingResultView test={finished} onAgain={() => startAgain()} onPractise={startAgain} />
        ) : words.length === 0 ? (
          <EmptyResult title="Add your text">Paste or write a passage above. The test starts with your first key.</EmptyResult>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="flex items-baseline gap-6">
                <p className="text-4xl font-bold tabular-nums text-foreground" role="timer" aria-label="Time left">
                  {clock(Math.ceil(limit - elapsed))}
                </p>
                {settings.showSpeed && isRunning && (
                  <p className="text-[0.9375rem] tabular-nums text-muted-foreground">
                    <b className="text-foreground">{elapsed < 2 ? "..." : Math.round(speedOf(rightSoFar, elapsed))}</b> wpm, <b className="text-foreground">{Math.floor(accuracyOf(run.strokes))}%</b> right
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <ToolButton look="outline" onClick={() => startAgain()}>
                  {isRunning ? "Start again" : "New text"}
                </ToolButton>
                {isRunning && (
                  <ToolButton disabled={elapsed < MIN_SECONDS} onClick={() => finish(run, elapsed)}>
                    Finish
                  </ToolButton>
                )}
              </div>
            </div>
            {drillWords && <p className="text-[0.9375rem] text-muted-foreground">Practising the words you missed. Change the test above to leave this.</p>}
            <TypingArea words={words} text={run.text} showMistakes={settings.showMistakes} inputRef={inputRef} onInput={type} onRestart={() => startAgain()} />
            <p className="text-sm text-muted-foreground">
              The clock starts with your first key. Space moves to the next word{settings.canGoBack ? ", Backspace goes back" : ""} and Esc starts again. English only for now.
            </p>
          </>
        )}
        <KeyboardHeat counts={keyRecord} onPractise={() => { change({ purpose: "practice", kind: "weak" }); startAgain(null) }} onClear={() => saveKeyRecord([])} />
        <PastResults past={past} onClear={() => savePast([])} />
      </section>
    </div>
  )
}
