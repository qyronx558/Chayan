"use client"

import { useState } from "react"
import { ArrowLeft, ArrowRight, Download, RotateCw, Trash2 } from "lucide-react"
import { Notice } from "@/components/ui/notice"
import { ChoiceGroup, Field, TextInput, ToolButton, ToolColumns } from "@/components/tools/fields"
import { FilePicker } from "@/components/tools/FilePicker"
import { SourceNote } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { openPhoto } from "@/lib/open-photo"
import { toKb } from "@/lib/tools/fit-size"
import { buildPdf, LockedPdfError, openPdf, thumbnailOf, type BuildResult, type KitPage, type KitSource } from "@/lib/tools/pdf-kit"
import { saveFile } from "@/lib/tools/save-file"
import { PDF_LIMITS } from "@/lib/tools/upload-specs"

const MAX_PAGES = 60
const MAX_FILE_MB = 40
const BYTES_PER_MB = 1024 * 1024
const NO_LIMIT = "none"
const OWN_LIMIT = "own"
const LIMIT_OPTIONS = [
  { value: NO_LIMIT, label: "No limit", detail: "Best quality" },
  ...PDF_LIMITS.map(({ id, label, maxKb }) => ({ value: id as string, label, detail: `Up to ${maxKb} KB` })),
  { value: OWN_LIMIT, label: "Another limit", detail: "Type the KB from your form" },
]
const OUTPUT_NAME = "document.pdf"

class TooManyPagesError extends Error {}
class LargeFileError extends Error {}

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name)

function openingError(name: string, error: unknown): string {
  if (error instanceof LockedPdfError) return `${name} has a password. Save a copy without the password, then add it again.`
  if (error instanceof LargeFileError) return `${name} is over ${MAX_FILE_MB} MB, which is too large for a phone or browser to handle safely.`
  if (error instanceof TooManyPagesError) return `${name} was not added. This tool takes up to ${MAX_PAGES} pages in all.`
  return `${name} could not be opened. It may be damaged, or not a PDF, JPG or PNG file.`
}

async function openFile(file: File): Promise<KitSource> {
  if (file.size > MAX_FILE_MB * BYTES_PER_MB) throw new LargeFileError()
  if (isPdf(file)) return openPdf(file.name, new Uint8Array(await file.arrayBuffer()))
  return { kind: "photo", name: file.name, canvas: (await openPhoto(file)).source }
}

async function pagesOf(source: KitSource, room: number): Promise<KitPage[]> {
  const count = source.kind === "pdf" ? source.reader.numPages : 1
  if (count > room) throw new TooManyPagesError()
  const pages: KitPage[] = []
  for (let index = 0; index < count; index++) pages.push({ id: crypto.randomUUID(), source, index, turn: 0, thumbnail: await thumbnailOf(source, index) })
  return pages
}

function PageTile({ page, position, total, onMove, onTurn, onRemove }: { page: KitPage; position: number; total: number; onMove: (by: number) => void; onTurn: () => void; onRemove: () => void }) {
  const name = `page ${position + 1}`
  const actions = [
    { label: `Move ${name} earlier`, icon: ArrowLeft, onClick: () => onMove(-1), disabled: position === 0 },
    { label: `Move ${name} later`, icon: ArrowRight, onClick: () => onMove(1), disabled: position === total - 1 },
    { label: `Turn ${name} right`, icon: RotateCw, onClick: onTurn, disabled: false },
    { label: `Remove ${name}`, icon: Trash2, onClick: onRemove, disabled: false },
  ]
  return (
    <li className="cj-card min-w-0 overflow-hidden">
      <div className="flex aspect-square items-center justify-center overflow-hidden bg-[var(--cj-surface-2)] p-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn in this browser, there is no address to optimise */}
        <img src={page.thumbnail} alt={`Page ${position + 1}, from ${page.source.name}`} className="max-h-full max-w-full rounded-[4px] bg-white shadow-[var(--cj-shadow)] transition-[rotate] duration-200" style={{ rotate: `${page.turn}deg` }} />
      </div>
      <p className="flex items-center gap-2 px-3 pt-3 text-sm text-muted-foreground">
        <strong className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[var(--tool)] px-1.5 text-xs tabular-nums text-white">{position + 1}</strong>
        <span className="truncate">{page.source.name}</span>
      </p>
      <div className="grid grid-cols-4 p-1">
        {actions.map(({ label, icon: Icon, onClick, disabled }) => (
          <button key={label} type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex h-11 items-center justify-center rounded-[10px] text-foreground transition-colors hover:bg-[var(--tool-soft)] disabled:opacity-35">
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        ))}
      </div>
    </li>
  )
}

function BuildNotice({ result, maxKb, onRedraw }: { result: BuildResult; maxKb: number | null; onRedraw: () => void }) {
  if (result.status === "needs-redraw") {
    return (
      <Notice tone="warn" title={`The file is ${result.smallestKb} KB, over your limit of ${maxKb} KB`} action={<ToolButton onClick={onRedraw}>Redraw pages as pictures</ToolButton>}>
        We can make it smaller by redrawing the pages as pictures. Text in the new file cannot be selected or searched, and a digital signature will not carry over. Your original stays as it is.
      </Notice>
    )
  }
  if (result.status === "too-big") {
    return (
      <Notice tone="warn" title={`We can't reach ${maxKb} KB and keep it readable`}>
        The smallest readable file is {result.smallestKb} KB. Remove pages you don&apos;t need, or make a separate PDF for each document.
      </Notice>
    )
  }
  return (
    <Notice tone="success" title={`Your PDF is ready: ${toKb(result.bytes.length)} KB`} action={<ToolButton onClick={() => saveFile(result.bytes, OUTPUT_NAME, "application/pdf")}><Download className="h-4 w-4" aria-hidden />Download PDF</ToolButton>}>
      {result.isRedrawn ? "Pages were redrawn as pictures. Open the file and check that small text is readable before you upload it." : "Open it once and check the pages before you upload it."}
    </Notice>
  )
}

export default function DocumentKitClient() {
  const today = useToday()
  const [pages, setPages] = useState<KitPage[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [limit, setLimit] = useState<string>(NO_LIMIT)
  const [ownKb, setOwnKb] = useState("")
  const [work, setWork] = useState<"idle" | "opening" | "building">("idle")
  const [result, setResult] = useState<BuildResult | null>(null)

  const preset = PDF_LIMITS.find((entry) => entry.id === limit)
  const maxKb = preset?.maxKb ?? (limit === OWN_LIMIT ? Number(ownKb) || null : null)
  const isLimitMissing = limit === OWN_LIMIT && !maxKb
  const isBusy = work !== "idle"

  function change(next: KitPage[]) {
    setPages(next)
    setResult(null)
  }

  async function add(files: File[]) {
    setWork("opening")
    const problems: string[] = []
    let next = pages
    for (const file of files) {
      try {
        next = [...next, ...(await pagesOf(await openFile(file), MAX_PAGES - next.length))]
      } catch (error) {
        problems.push(openingError(file.name, error))
      }
    }
    change(next)
    setErrors(problems)
    setWork("idle")
  }

  async function build(canRedraw: boolean) {
    setWork("building")
    setErrors([])
    try {
      setResult(await buildPdf(pages, maxKb, canRedraw))
    } catch {
      setResult(null)
      setErrors(["We couldn't make this PDF. Try with fewer pages, or remove the page added last."])
    } finally {
      setWork("idle")
    }
  }

  function move(from: number, by: number) {
    const next = [...pages]
    next.splice(from + by, 0, ...next.splice(from, 1))
    change(next)
  }

  const picker = <FilePicker label={pages.length ? "Add more files" : "Choose files"} title="Add PDFs or photos of documents" accept="application/pdf,image/*" multiple isCompact={pages.length > 0} disabled={isBusy} onFiles={add} />
  return (
    <ToolColumns
      inputsLabel="What the form needs"
      inputs={
        <>
          <ChoiceGroup label="Size limit" options={LIMIT_OPTIONS} value={limit} isDisabled={isBusy} onChange={(value) => { setLimit(value); setResult(null) }} />
          {limit === OWN_LIMIT && (
            <Field label="Maximum KB" hint="1 MB is 1024 KB.">
              {(props) => <TextInput {...props} inputMode="numeric" maxLength={5} value={ownKb} disabled={isBusy} onChange={(event) => { setOwnKb(event.target.value.replace(/\D/g, "")); setResult(null) }} />}
            </Field>
          )}
          {preset && <SourceNote source={preset.source} today={today} />}
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>Photos become A4 pages.</li>
            <li>PDFs are joined in the order you set.</li>
            <li>Turn or remove any page before saving.</li>
          </ul>
        </>
      }
    >
      <div className="space-y-5">
        {errors.length > 0 && (
          <Notice tone="alert">
            <ul className="space-y-1">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </Notice>
        )}
        {pages.length > 0 && (
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-label="Pages in the new PDF">
            {pages.map((page, position) => (
              <PageTile
                key={page.id}
                page={page}
                position={position}
                total={pages.length}
                onMove={(by) => move(position, by)}
                onTurn={() => change(pages.map((other) => (other.id === page.id ? { ...page, turn: (page.turn + 90) % 360 } : other)))}
                onRemove={() => change(pages.filter((other) => other.id !== page.id))}
              />
            ))}
          </ol>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {pages.length > 0 && (
            <ToolButton onClick={() => build(false)} disabled={isBusy || isLimitMissing}>
              {work === "building" ? "Making the PDF…" : `Make PDF (${pages.length} ${pages.length === 1 ? "page" : "pages"})`}
            </ToolButton>
          )}
          {pages.length === 0 ? <div className="w-full">{picker}</div> : picker}
        </div>
        <p role="status" className="text-muted-foreground">
          {work === "opening" && "Opening your files…"}
          {isLimitMissing && pages.length > 0 && "Type the maximum KB to continue."}
        </p>
        {result && !isBusy && <BuildNotice result={result} maxKb={maxKb} onRedraw={() => build(true)} />}
      </div>
    </ToolColumns>
  )
}
