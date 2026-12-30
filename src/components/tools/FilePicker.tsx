"use client"

import { useRef, useState, type DragEvent } from "react"
import { Upload } from "lucide-react"
import { ToolButton } from "@/components/tools/fields"

/** Choose or drop files. They are read in the browser and go nowhere else. */
export function FilePicker({ label, title, accept, multiple = false, isCompact = false, disabled = false, onFiles }: { label: string; title: string; accept: string; multiple?: boolean; isCompact?: boolean; disabled?: boolean; onFiles: (files: File[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isOver, setIsOver] = useState(false)

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setIsOver(false)
    const files = [...event.dataTransfer.files]
    if (files.length > 0 && !disabled) onFiles(multiple ? files : files.slice(0, 1))
  }

  const button = (
    <ToolButton look={isCompact ? "outline" : "primary"} disabled={disabled} onClick={() => inputRef.current?.click()}>
      <Upload className="h-4 w-4" aria-hidden />
      {label}
    </ToolButton>
  )
  return (
    <div onDragOver={(event) => { event.preventDefault(); setIsOver(true) }} onDragLeave={() => setIsOver(false)} onDrop={onDrop}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ""
          if (files.length > 0) onFiles(files)
        }}
      />
      {isCompact ? (
        button
      ) : (
        <div className="tool-drop flex flex-col items-center px-6 py-12 text-center sm:py-16" data-over={isOver}>
          <p className="text-xl font-bold text-foreground">{title}</p>
          <p className="mb-6 mt-1.5 text-muted-foreground">Choose from your device, or drop here. Nothing is uploaded.</p>
          {button}
        </div>
      )}
    </div>
  )
}
