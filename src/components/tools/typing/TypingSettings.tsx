"use client"

import { CheckRow, ChoiceGroup, Disclosure, Field, SelectInput } from "@/components/tools/fields"
import { SourceNote } from "@/components/tools/verdict"
import { EXAM_TESTS } from "@/lib/tools/typing"
import { TEXT_KINDS, type TextKind } from "@/lib/tools/typing-text"

const PURPOSES = [
  { value: "practice", label: "Practice" },
  { value: "exam", label: "SSC exam" },
] as const

const TIMES = [
  { value: "15", label: "15 sec" },
  { value: "30", label: "30 sec" },
  { value: "60", label: "1 min" },
  { value: "120", label: "2 min" },
  { value: "300", label: "5 min" },
] as const

export interface Settings {
  purpose: (typeof PURPOSES)[number]["value"]
  seconds: (typeof TIMES)[number]["value"]
  kind: TextKind
  ownText: string
  examId: string
  canGoBack: boolean
  showMistakes: boolean
  showSpeed: boolean
  hasSound: boolean
}

export const FIRST_SETTINGS: Settings = { purpose: "practice", seconds: "60", kind: "sentences", ownText: "", examId: EXAM_TESTS[0].id, canGoBack: true, showMistakes: true, showSpeed: true, hasSound: false }

export const timeLabel = (seconds: string) => TIMES.find((time) => time.value === seconds)!.label

export function TypingSettings({ settings, hasKeyRecord, today, onChange }: { settings: Settings; hasKeyRecord: boolean; today: string; onChange: (change: Partial<Settings>) => void }) {
  const exam = EXAM_TESTS.find((test) => test.id === settings.examId)!
  return (
    <section aria-label="Choose a test" className="cj-card px-5 pb-2 pt-5">
      <div className="grid grid-cols-[2fr_3fr] gap-x-4 gap-y-4 lg:grid-cols-[auto_12rem_minmax(0,1fr)] lg:gap-x-8">
        <div className="col-span-2 lg:col-span-1">
          <ChoiceGroup label="Test" options={PURPOSES} value={settings.purpose} onChange={(purpose) => onChange({ purpose })} />
        </div>
        {settings.purpose === "practice" ? (
          <>
            <Field label="Time">
              {(props) => (
                <SelectInput {...props} value={settings.seconds} onChange={(event) => onChange({ seconds: event.target.value as Settings["seconds"] })}>
                  {TIMES.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label="Text" hint={settings.kind === "weak" && !hasKeyRecord ? "Finish one test first. Until then you get common words." : undefined}>
              {(props) => (
                <SelectInput {...props} value={settings.kind} onChange={(event) => onChange({ kind: event.target.value as TextKind })}>
                  {TEXT_KINDS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
          </>
        ) : (
          <Field label="Exam" hint={`The notice asks for ${exam.targetText}.`} className="col-span-2">
            {(props) => (
              <SelectInput {...props} value={settings.examId} onChange={(event) => onChange({ examId: event.target.value })}>
                {EXAM_TESTS.map(({ id, label, minutes }) => (
                  <option key={id} value={id}>
                    {label} ({minutes} min)
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
        )}
      </div>
      {settings.purpose === "practice" && settings.kind === "own" && (
        <Field label="Your text" hint="Paste a passage in English. It stays in this browser tab." className="mt-4">
          {(props) => <textarea {...props} className="tool-field" rows={3} maxLength={6000} value={settings.ownText} onChange={(event) => onChange({ ownText: event.target.value })} />}
        </Field>
      )}
      {settings.purpose === "exam" && <SourceNote source={exam.source} today={today} className="mt-3" />}
      <Disclosure title="Options" className="mt-2">
        <div className="grid gap-x-10 pb-2 sm:grid-cols-2">
          <CheckRow label="Allow Backspace" hint="Turn it off to build accuracy" checked={settings.canGoBack} onChange={(canGoBack) => onChange({ canGoBack })} />
          <CheckRow label="Show mistakes while typing" checked={settings.showMistakes} onChange={(showMistakes) => onChange({ showMistakes })} />
          <CheckRow label="Show speed while typing" checked={settings.showSpeed} onChange={(showSpeed) => onChange({ showSpeed })} />
          <CheckRow label="Key sound" hint="A lower sound for a wrong key" checked={settings.hasSound} onChange={(hasSound) => onChange({ hasSound })} />
        </div>
      </Disclosure>
    </section>
  )
}
