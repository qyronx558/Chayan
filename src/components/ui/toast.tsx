"use client"

import * as React from "react"
import { CircleAlert, CircleCheck, Info, X } from "lucide-react"
import { cn } from "@/lib/utils"

type ToastVariant = "default" | "destructive" | "success"

export interface ToastActionButton {
 label: string
 onClick: () => void
}

interface Toast {
 id: string
 message: string
 variant: ToastVariant
 action?: ToastActionButton
}

interface ToastState {
 toasts: Toast[]
}

type ToastAction =
 | { type: "ADD_TOAST"; toast: Toast }
 | { type: "REMOVE_TOAST"; id: string }

let listeners: Array<(state: ToastState) => void> = []
let memoryState: ToastState = { toasts: [] }

function dispatch(action: ToastAction) {
 switch (action.type) {
  case "ADD_TOAST":
   memoryState = { toasts: [...memoryState.toasts, action.toast] }
   break
  case "REMOVE_TOAST":
   memoryState = {
    toasts: memoryState.toasts.filter((t) => t.id !== action.id),
   }
   break
 }
 listeners.forEach((listener) => listener(memoryState))
}

let count = 0
function genId() {
 count = (count + 1) % Number.MAX_SAFE_INTEGER
 return count.toString()
}

function toast(message: string, variant: ToastVariant = "default", action?: ToastActionButton) {
 const id = genId()
 dispatch({ type: "ADD_TOAST", toast: { id, message, variant, action } })
 setTimeout(() => {
  dispatch({ type: "REMOVE_TOAST", id })
 }, action ? 9000 : 4000)
 return id
}

function useToast() {
 const [state, setState] = React.useState<ToastState>(memoryState)

 React.useEffect(() => {
  listeners.push(setState)
  return () => {
   listeners = listeners.filter((l) => l !== setState)
  }
 }, [])

 return {
  ...state,
  toast,
  dismiss: (id: string) => dispatch({ type: "REMOVE_TOAST", id }),
 }
}

const variantIcons: Record<ToastVariant, { icon: typeof Info; color: string }> = {
 default: { icon: Info, color: "text-muted-foreground" },
 destructive: { icon: CircleAlert, color: "text-brick" },
 success: { icon: CircleCheck, color: "text-ap-good" },
}

function Toaster() {
 const { toasts, dismiss } = useToast()

 return (
  <div
   data-toaster
   role="status"
   aria-live="polite"
   style={{ fontFamily: "var(--font-outlier)" }}
   className="pointer-events-none fixed bottom-0 right-0 z-[100] flex max-h-screen w-full flex-col-reverse gap-2 p-4 sm:max-w-[420px]"
  >
   {toasts.map((t) => {
    const { icon: Icon, color } = variantIcons[t.variant]
    return (
     <div
      key={t.id}
      className="pointer-events-auto flex items-center gap-3 rounded-[16px] border border-rule bg-background py-1.5 pl-4 pr-1.5 text-foreground shadow-[0_16px_40px_-12px_rgb(0_0_0/.35)] animate-in slide-in-from-bottom-2"
     >
      <Icon className={cn("h-5 w-5 shrink-0", color)} aria-hidden />
      <p className="min-w-0 flex-1 break-words py-2 text-sm font-medium">{t.message}</p>
      {t.action && (
       <button
        type="button"
        onClick={() => { t.action?.onClick(); dismiss(t.id) }}
        className="h-9 shrink-0 rounded-full bg-foreground px-4 text-sm font-semibold text-background"
       >
        {t.action.label}
       </button>
      )}
      <button
       type="button"
       onClick={() => dismiss(t.id)}
       aria-label="Close message"
       className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
      >
       <X className="h-4 w-4" aria-hidden />
      </button>
     </div>
    )
   })}
  </div>
 )
}

export { toast, useToast, Toaster }
export type { ToastVariant }
