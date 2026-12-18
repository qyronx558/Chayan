"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { Moon, Sun, Laptop } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
 DropdownMenu,
 DropdownMenuTrigger,
 DropdownMenuContent,
 DropdownMenuItem,
} from "@/components/ui/dropdown-menu"

export function ThemeToggle() {
 const { theme, setTheme } = useTheme()
 const [mounted, setMounted] = React.useState(false)

 React.useEffect(() => {
  const timer = setTimeout(() => setMounted(true), 0)
  return () => clearTimeout(timer)
 }, [])

 if (!mounted) {
  return (
   <Button variant="ghost" size="icon" disabled>
    <Sun className="h-5 w-5" />
   </Button>
  )
 }

 return (
  <DropdownMenu>
   <DropdownMenuTrigger asChild>
    <Button variant="ghost" size="icon" className="relative rounded-full">
     <span className="transition-transform duration-200">
      {theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
     </span>
     <span className="sr-only">Toggle theme</span>
    </Button>
   </DropdownMenuTrigger>
   <DropdownMenuContent align="end">
    <DropdownMenuItem onClick={() => setTheme("light")} className="gap-2">
     <Sun className="h-4 w-4" />
     Light
    </DropdownMenuItem>
    <DropdownMenuItem onClick={() => setTheme("dark")} className="gap-2">
     <Moon className="h-4 w-4" />
     Dark
    </DropdownMenuItem>
    <DropdownMenuItem onClick={() => setTheme("system")} className="gap-2">
     <Laptop className="h-4 w-4" />
     System
    </DropdownMenuItem>
   </DropdownMenuContent>
  </DropdownMenu>
 )
}
