import { Kalam, Courier_Prime } from "next/font/google"

/* A hand-lettered face used sparingly for human notes. */
export const handFont = Kalam({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
})

/* Typewriter face for typed office notices and library catalogue cards. */
export const typeFont = Courier_Prime({
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
})
