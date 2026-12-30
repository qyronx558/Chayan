"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Download, RotateCw } from "lucide-react"
import { Notice } from "@/components/ui/notice"
import { CropCanvas } from "@/components/tools/CropCanvas"
import { CheckRow, ChoiceGroup, Disclosure, Field, Slider, TextInput, ToolButton, ToolColumns } from "@/components/tools/fields"
import { FilePicker } from "@/components/tools/FilePicker"
import { SourceNote } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { openPhoto, type OpenPhoto } from "@/lib/open-photo"
import { changeEdit, INITIAL_EDIT, MAX_ZOOM, type PhotoEdit } from "@/lib/photo-crop"
import { toKb, type FitResult } from "@/lib/tools/fit-size"
import { isTooSmall, makeUpload, pictureFrame, type UploadLook } from "@/lib/tools/render-upload"
import { saveFile } from "@/lib/tools/save-file"
import { IMAGE_SPECS, LIVE_CAPTURE, SPEC_EXAMS, type ImageSpec } from "@/lib/tools/upload-specs"

const CUSTOM = "custom"
const EXAM_OPTIONS = [...SPEC_EXAMS.map((exam) => ({ value: exam, label: exam.split(" ")[0] })), { value: CUSTOM, label: "Other form" }]
const ENCODE_DELAY_MS = 250
const SIDE_LIMITS = { min: 50, max: 3000 }
const LARGEST_KB = 5000

type Target = Pick<ImageSpec, "width" | "height" | "minKb" | "maxKb" | "dpi"> & { fileName: string }

const START_OWN = { width: "350", height: "450", minKb: "20", maxKb: "50" }

function readNumber(text: string, min: number, max: number): number | null {
  const value = Number(text)
  return text !== "" && Number.isInteger(value) && value >= min && value <= max ? value : null
}

function ownTarget(own: typeof START_OWN): Target | null {
  const width = readNumber(own.width, SIDE_LIMITS.min, SIDE_LIMITS.max)
  const height = readNumber(own.height, SIDE_LIMITS.min, SIDE_LIMITS.max)
  const maxKb = readNumber(own.maxKb, 5, LARGEST_KB)
  const minKb = own.minKb === "" ? 0 : readNumber(own.minKb, 0, LARGEST_KB)
  // One KB of room is needed because forms count 1000 or 1024 bytes to a KB.
  if (width === null || height === null || maxKb === null || minKb === null || minKb * 1024 >= maxKb * 1000) return null
  return { width, height, minKb, maxKb, dpi: 200, fileName: "picture.jpg" }
}

const specTarget = (spec: ImageSpec): Target => ({ ...spec, fileName: `${spec.document.toLowerCase().replace(/ /g, "-")}.jpg` })

function OwnSizeFields({ own, onChange, isValid }: { own: typeof START_OWN; onChange: (own: typeof START_OWN) => void; isValid: boolean }) {
  const fields: [keyof typeof START_OWN, string][] = [
    ["width", "Width (px)"],
    ["height", "Height (px)"],
    ["minKb", "Minimum KB"],
    ["maxKb", "Maximum KB"],
  ]
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([key, label]) => (
          <Field key={key} label={label}>
            {(props) => <TextInput {...props} inputMode="numeric" maxLength={4} value={own[key]} onChange={(event) => onChange({ ...own, [key]: event.target.value.replace(/\D/g, "") })} />}
          </Field>
        ))}
      </div>
      <p className={isValid ? "mt-2 text-sm text-muted-foreground" : "mt-2 text-sm text-brick"} role={isValid ? undefined : "alert"}>
        {isValid ? "Copy these from the form or the notice." : `Use ${SIDE_LIMITS.min} to ${SIDE_LIMITS.max} pixels, and a maximum KB that is above the minimum.`}
      </p>
    </div>
  )
}

function SpecDetails({ spec, today }: { spec: ImageSpec; today: string }) {
  const live = LIVE_CAPTURE.find((capture) => capture.exam === spec.exam)
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {!spec.isSizeOfficial && <p className="text-muted-foreground">The instructions give no pixel size. We picked a clear one of the right shape.</p>}
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        {spec.tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
      {live && <Notice tone="info">{live.message}</Notice>}
      <SourceNote source={spec.source} today={today} />
    </div>
  )
}

/** Makes the file again a moment after the last change. Null while it is being made. */
function useUploadFile(picture: OpenPhoto, target: Target, look: UploadLook) {
  const key = useMemo(() => ({ picture, target, look }), [picture, target, look])
  const [made, setMade] = useState<{ key: object; result: FitResult | "failed" } | null>(null)
  useEffect(() => {
    let isStale = false
    const timer = setTimeout(async () => {
      const result = await makeUpload(picture, target, look, target, target.dpi).catch(() => "failed" as const)
      if (!isStale) setMade({ key, result })
    }, ENCODE_DELAY_MS)
    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [key, picture, target, look])
  return made?.key === key ? made.result : null
}

/** The file size between what the form allows. */
function SizeMeter({ kb, minKb, maxKb }: { kb: number | null; minKb: number; maxKb: number }) {
  const share = kb === null ? 0 : Math.min(100, (kb / maxKb) * 100)
  return (
    <div className="mt-2.5">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-[var(--cj-surface)]" aria-hidden>
        <div className="h-full rounded-full bg-[var(--tool)]" style={{ width: `${share}%` }} />
        {minKb > 0 && <span className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${(minKb / maxKb) * 100}%` }} />}
      </div>
      <p className="mt-1.5 text-[0.8125rem] tabular-nums text-muted-foreground">{minKb > 0 ? `The form allows ${minKb} to ${maxKb} KB` : `The form allows up to ${maxKb} KB`}</p>
    </div>
  )
}

function ResultBar({ result, target }: { result: FitResult | "failed" | null; target: Target }) {
  if (result === "failed") return <Notice tone="alert">We couldn&apos;t make this file. Try another picture or a smaller size.</Notice>
  if (result && !result.ok) {
    return (
      <Notice tone="warn" title={`This picture does not go under ${target.maxKb} KB`}>
        The smallest clear file is {result.smallestKb} KB at {target.width} × {target.height} pixels. Use fewer pixels if the form allows it.
      </Notice>
    )
  }
  return (
    <div className="tool-soft flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="min-w-0 flex-1 basis-56">
        <p role="status" className="font-bold tabular-nums text-foreground">
          {result ? `${toKb(result.bytes.length)} KB, ${target.width} × ${target.height} pixels` : "Making the file…"}
        </p>
        <SizeMeter kb={result ? toKb(result.bytes.length) : null} minKb={target.minKb} maxKb={target.maxKb} />
      </div>
      <ToolButton disabled={!result} onClick={() => result && saveFile(result.bytes, target.fileName, "image/jpeg")}>
        <Download className="h-4 w-4" aria-hidden />
        Download JPG
      </ToolButton>
    </div>
  )
}

function Editor({ picture, target, isInk, isPhoto }: { picture: OpenPhoto; target: Target; isInk: boolean; isPhoto: boolean }) {
  const [edit, setEdit] = useState<PhotoEdit>(INITIAL_EDIT)
  const [isWhole, setIsWhole] = useState(isInk)
  const [isInkCleaned, setIsInkCleaned] = useState(isInk)
  const [captionText, setCaptionText] = useState({ name: "", date: "" })
  const caption = useMemo(() => [captionText.name, captionText.date].map((line) => line.trim()).filter(Boolean), [captionText])
  const look = useMemo(() => ({ edit, isWhole, isInkCleaned, caption }), [edit, isWhole, isInkCleaned, caption])
  const result = useUploadFile(picture, target, look)
  const frame = pictureFrame(target, look)
  const change = useCallback((patch: Partial<PhotoEdit>) => setEdit((current) => changeEdit(current, patch, picture, frame)), [picture, frame])

  return (
    <div className="space-y-5">
      <div className="tool-stage px-4 py-6 sm:py-8">
        <CropCanvas picture={picture} size={target} look={look} frame={frame} onChange={setEdit} />
        <p className="mt-5 text-center text-sm font-medium text-foreground">Drag to move. Pinch or use the slider to zoom.</p>
      </div>
      {isTooSmall(picture, target, look) && <Notice tone="warn">This picture has too few pixels for this size and may look soft. A closer or larger photo will be clearer.</Notice>}
      <ResultBar result={result} target={target} />
      <div className="cj-card space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">Adjust</h3>
          <ToolButton look="outline" onClick={() => change({ quarter: edit.quarter + 1 })}>
            <RotateCw className="h-4 w-4" aria-hidden />
            Turn right
          </ToolButton>
        </div>
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          <Slider label="Zoom" valueText={`${Math.round(edit.zoom * 100)}%`} min={1} max={MAX_ZOOM} step={0.01} value={edit.zoom} onChange={(event) => change({ zoom: Number(event.target.value) })} />
          <Slider label="Straighten" valueText={`${edit.tilt}°`} min={-15} max={15} step={0.5} value={edit.tilt} onChange={(event) => change({ tilt: Number(event.target.value) })} />
          <Slider label="Brightness" valueText={`${edit.brightness}`} min={-50} max={50} value={edit.brightness} onChange={(event) => change({ brightness: Number(event.target.value) })} />
          <Slider label="Contrast" valueText={`${edit.contrast}`} min={-50} max={50} value={edit.contrast} onChange={(event) => change({ contrast: Number(event.target.value) })} />
        </div>
        <div>
          <CheckRow
            label="Show the whole picture"
            hint="Adds white at the sides instead of cutting the edges"
            checked={isWhole}
            onChange={(checked) => {
              setIsWhole(checked)
              setEdit((current) => ({ ...current, x: 0, y: 0, zoom: 1 }))
            }}
          />
          {!isPhoto && <CheckRow label="Clean the paper" hint="Makes the paper white and the ink dark, also under a shadow" checked={isInkCleaned} onChange={setIsInkCleaned} />}
        </div>
        {!isInk && (
          <Disclosure title="Print a name and date under the photo">
            <p className="mb-3 text-[0.9375rem] text-muted-foreground">Only if the notice asks for it. Many forms reject a photo with text.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">{(props) => <TextInput {...props} maxLength={40} value={captionText.name} onChange={(event) => setCaptionText({ ...captionText, name: event.target.value })} />}</Field>
              <Field label="Date of the photo">{(props) => <TextInput {...props} maxLength={20} placeholder="DD/MM/YYYY" value={captionText.date} onChange={(event) => setCaptionText({ ...captionText, date: event.target.value })} />}</Field>
            </div>
          </Disclosure>
        )}
      </div>
    </div>
  )
}

export default function PhotoResizerClient() {
  const today = useToday()
  const [choice, setChoice] = useState<string>("ibps-photo")
  const [own, setOwn] = useState(START_OWN)
  const [picture, setPicture] = useState<OpenPhoto | null>(null)
  const [error, setError] = useState("")

  const spec = IMAGE_SPECS.find((entry) => entry.id === choice)
  const documents = IMAGE_SPECS.filter((entry) => entry.exam === spec?.exam)
  const target = useMemo(() => (spec ? specTarget(spec) : ownTarget(own)), [spec, own])

  async function pick([file]: File[]) {
    setError("")
    try {
      setPicture(await openPhoto(file))
    } catch {
      setError("We couldn't open this file. Use a JPG, PNG or WebP picture. iPhone HEIC photos may need to be saved as JPG first.")
    }
  }

  const picker = <FilePicker label={picture ? "Choose another picture" : "Choose a picture"} title="Add your photo or signature" accept="image/*" isCompact={picture !== null} onFiles={pick} />
  return (
    <ToolColumns
      inputsLabel="What the form needs"
      inputs={
        <>
          <ChoiceGroup label="Which form?" options={EXAM_OPTIONS} value={spec?.exam ?? CUSTOM} onChange={(exam) => setChoice(IMAGE_SPECS.find((entry) => entry.exam === exam)?.id ?? CUSTOM)} />
          {spec && (
            <ChoiceGroup
              label="Which file?"
              options={documents.map(({ id, document, width, height, minKb, maxKb }) => ({ value: id, label: document, detail: `${width} × ${height} px, ${minKb} to ${maxKb} KB` }))}
              value={choice}
              onChange={setChoice}
            />
          )}
          {spec ? <SpecDetails spec={spec} today={today} /> : <OwnSizeFields own={own} onChange={setOwn} isValid={target !== null} />}
        </>
      }
    >
      <div className="space-y-5">
        {error && <Notice tone="alert">{error}</Notice>}
        {picture && target && <Editor key={`${picture.id}-${choice}`} picture={picture} target={target} isInk={spec?.isInk ?? false} isPhoto={spec?.document === "Photo"} />}
        {picker}
        <p className="text-[0.9375rem] text-muted-foreground">
          Need a PDF instead?{" "}
          <Link href="/tools/document-kit" className="font-semibold text-foreground underline underline-offset-4">
            Turn photos into a PDF
          </Link>
        </p>
      </div>
    </ToolColumns>
  )
}
