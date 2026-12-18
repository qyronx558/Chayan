import type { ReactNode } from "react"
import "@/app/landing.css"
import { AccountShell } from "@/components/account/AccountShell"

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AccountShell>{children}</AccountShell>
}
