"use client"

import { useRef, useState } from "react"
import { Camera, Crop, Eye, Trash2, Upload } from "lucide-react"
import { cn } from "@/lib/utils"
import { initialsFor } from "@/lib/profile"
import { toast } from "@/components/ui/toast"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ACCOUNT_DIALOG } from "@/components/account/ui"
import { ConfirmDialog } from "@/components/account/ConfirmDialog"
import { PhotoEditor } from "@/components/profile/PhotoEditor"
import { openPhoto, type OpenPhoto } from "@/lib/open-photo"

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
/** Only the small crop is uploaded, so large phone photos are welcome. */
const MAX_FILE = 25 * 1024 * 1024

const ITEM = "min-h-10 gap-3 rounded-[10px] px-2.5 text-sm font-medium focus:bg-paper-2"

/** The profile photo with everything one can do to it: add, view, edit, replace, remove. */
export function ProfilePhoto({
  src,
  name,
  email,
  onChange,
  showLabel,
  className,
}: {
  src: string | null
  name: string | null
  email: string
  onChange: (url: string | null) => Promise<void>
  /** Shows a worded button beside the photo as well. */
  showLabel?: boolean
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<OpenPhoto | null>(null)
  const [opening, setOpening] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function editFile(file: File | undefined) {
    if (!file) return
    if (!TYPES.includes(file.type)) return void toast("Use a JPG, PNG, WEBP or GIF photo.", "destructive")
    if (file.size > MAX_FILE) return void toast("This photo is over 25 MB. Choose a smaller one.", "destructive")
    setOpening(true)
    try {
      setPhoto(await openPhoto(file))
    } catch {
      toast("This photo could not be opened. Try another one.", "destructive")
    } finally {
      setOpening(false)
    }
  }

  async function editCurrent() {
    if (!src) return
    setOpening(true)
    try {
      // Fresh copy: the cached one may not allow editing.
      const res = await fetch(src, { cache: "reload" })
      if (!res.ok) throw new Error("Photo not found")
      setPhoto(await openPhoto(await res.blob()))
    } catch {
      toast("The current photo could not be opened. Upload it again to edit it.", "destructive")
    } finally {
      setOpening(false)
    }
  }

  async function remove(): Promise<boolean> {
    try {
      const res = await fetch("/api/users/me/avatar", { method: "DELETE" })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        toast((json as { error?: string }).error || "The photo was not removed.", "destructive")
        return false
      }
      await onChange(null)
      toast("Photo removed", "success")
      return true
    } catch {
      toast("The photo was not removed. Check your connection.", "destructive")
      return false
    }
  }

  const avatar = (
    <Avatar className="h-full w-full rounded-full">
      <AvatarImage src={src ?? undefined} alt={name ? `Photo of ${name}` : "Profile photo"} className="rounded-full object-cover" />
      <AvatarFallback className="rounded-full bg-foreground text-[1.75em] font-semibold text-background">{initialsFor(name, email)}</AvatarFallback>
    </Avatar>
  )
  const pick = () => input.current?.click()
  const label = src ? "Change photo" : "Add photo"
  const badge = (
    <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border bg-[var(--cj-surface)] text-foreground">
      <Camera className="h-4 w-4" aria-hidden />
    </span>
  )
  const round = cn("relative block h-20 w-20 shrink-0 rounded-full transition-opacity hover:opacity-90", opening && "animate-pulse", className)
  const menu = (
    <DropdownMenuContent align="start" sideOffset={8} className="cj-home w-52 rounded-[16px] border-[var(--cj-border)] bg-[var(--cj-surface)] p-1.5">
      <DropdownMenuItem onSelect={() => setViewing(true)} className={ITEM}>
        <Eye className="h-4 w-4 text-muted-foreground" aria-hidden /> View
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={editCurrent} className={ITEM}>
        <Crop className="h-4 w-4 text-muted-foreground" aria-hidden /> Edit this photo
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={pick} className={ITEM}>
        <Upload className="h-4 w-4 text-muted-foreground" aria-hidden /> Upload a new one
      </DropdownMenuItem>
      <DropdownMenuSeparator className="mx-0 my-1" />
      <DropdownMenuItem onSelect={() => setRemoving(true)} className={cn(ITEM, "text-brick focus:text-brick")}>
        <Trash2 className="h-4 w-4" aria-hidden /> Remove
      </DropdownMenuItem>
    </DropdownMenuContent>
  )

  return (
    <div className="flex items-center gap-4">
      {src ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={round} disabled={opening} aria-label="Photo options">
                {avatar}
                {badge}
              </button>
            </DropdownMenuTrigger>
            {menu}
          </DropdownMenu>
          {showLabel && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="cj-btn cj-btn-outline" disabled={opening}>
                  {label}
                </button>
              </DropdownMenuTrigger>
              {menu}
            </DropdownMenu>
          )}
        </>
      ) : (
        <>
          <button type="button" className={round} disabled={opening} onClick={pick} aria-label={label}>
            {avatar}
            {badge}
          </button>
          {showLabel && (
            <button type="button" className="cj-btn cj-btn-outline" disabled={opening} onClick={pick}>
              {label}
            </button>
          )}
        </>
      )}

      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        className="hidden"
        aria-label="Choose a profile photo"
        tabIndex={-1}
        onChange={(e) => {
          editFile(e.target.files?.[0])
          e.target.value = ""
        }}
      />

      {photo && (
        <PhotoEditor
          key={photo.id}
          photo={photo}
          onClose={() => setPhoto(null)}
          onPickAnother={pick}
          onSaved={(url) => {
            setPhoto(null)
            toast("Photo saved", "success")
            onChange(url)
          }}
        />
      )}

      <Dialog open={viewing && !!src} onOpenChange={setViewing}>
        <DialogContent aria-describedby={undefined} className={ACCOUNT_DIALOG}>
          <DialogTitle className="cj-h3 !text-lg pr-8">{name || "Profile photo"}</DialogTitle>
          {/* eslint-disable-next-line @next/next/no-img-element -- photo hosts differ (Cloudinary, Google) */}
          {src && <img src={src} alt={name ? `Photo of ${name}` : "Profile photo"} className="mt-4 w-full rounded-[16px]" />}
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={removing} onOpenChange={setRemoving} title="Remove your photo?" text="Your initials will be shown instead." confirmLabel="Remove" onConfirm={remove} />
    </div>
  )
}
