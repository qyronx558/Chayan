import type { RuleSource } from "@/lib/tools/source"

export interface ImageSpec {
  id: string
  exam: string
  document: "Photo" | "Signature" | "Left thumb impression" | "Handwritten declaration"
  width: number
  height: number
  /** False when the notice gives no pixels and we picked a clear size of the right shape. */
  isSizeOfficial: boolean
  minKb: number
  maxKb: number
  dpi: number
  /** Written on paper: offer to clean the background and keep the whole picture. */
  isInk: boolean
  tips: string[]
  source: RuleSource
}

/** Exams that take this picture themselves, so no file is needed. */
export interface LiveCapture {
  exam: string
  message: string
  source: RuleSource
}

const CHECKED_ON = "2026-12-30"
const REVIEW_BY = "2027-05-01"
const source = (label: string, url: string): RuleSource => ({ label, url, checkedOn: CHECKED_ON, reviewBy: REVIEW_BY })

const SSC = source("SSC CHSL 2026 notice", "https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_chsl_2026.pdf")
const IBPS = source("IBPS CRP CSA-XVI notification", "https://www.ibps.in/wp-content/uploads/Notification_CRP_CSA_XVI-Final.pdf")
const UPSC = source("UPSC photo and signature instructions", "https://upsconline.nic.in/caf/assets/PDF/instruction-photo-signature-upload-upsc.pdf")

export const IMAGE_SPECS: ImageSpec[] = [
  { id: "ssc-signature", exam: "SSC (CGL, CHSL)", document: "Signature", width: 709, height: 236, isSizeOfficial: false, minKb: 10, maxKb: 20, dpi: 300, isInk: true, tips: ["The notice asks for about 6 cm by 2 cm.", "Sign clearly on white paper."], source: SSC },
  { id: "ibps-photo", exam: "IBPS (PO, Clerk)", document: "Photo", width: 200, height: 230, isSizeOfficial: true, minKb: 20, maxKb: 50, dpi: 200, isInk: false, tips: ["A recent colour photo on a light background.", "The form also takes a live photo."], source: IBPS },
  { id: "ibps-signature", exam: "IBPS (PO, Clerk)", document: "Signature", width: 140, height: 60, isSizeOfficial: true, minKb: 10, maxKb: 20, dpi: 200, isInk: true, tips: ["Black ink on white paper.", "Do not sign in capital letters."], source: IBPS },
  { id: "ibps-thumb", exam: "IBPS (PO, Clerk)", document: "Left thumb impression", width: 240, height: 240, isSizeOfficial: true, minKb: 20, maxKb: 50, dpi: 200, isInk: true, tips: ["Left thumb, black or blue ink, on white paper."], source: IBPS },
  { id: "ibps-declaration", exam: "IBPS (PO, Clerk)", document: "Handwritten declaration", width: 800, height: 400, isSizeOfficial: true, minKb: 50, maxKb: 100, dpi: 200, isInk: true, tips: ["Write it yourself, in English, in black ink.", "Do not write in capital letters."], source: IBPS },
  { id: "upsc-photo", exam: "UPSC", document: "Photo", width: 600, height: 750, isSizeOfficial: false, minKb: 20, maxKb: 200, dpi: 300, isInk: false, tips: ["Plain white background, with your face filling about three quarters of the photo.", "The form also takes a live photo, which must match."], source: UPSC },
  { id: "upsc-signature", exam: "UPSC", document: "Signature", width: 500, height: 500, isSizeOfficial: true, minKb: 20, maxKb: 100, dpi: 300, isInk: true, tips: ["Sign three times, one below the other, in black ink, with a gap between them.", "All three signatures go in one picture."], source: UPSC },
]

export const LIVE_CAPTURE: LiveCapture[] = [
  { exam: "SSC (CGL, CHSL)", message: "SSC takes your photo live in the form, so there is no photo to upload.", source: SSC },
]

/** Certificates for IBPS: PDF, A4, up to 500 KB. */
export const PDF_LIMITS = [{ id: "ibps-pdf", label: "IBPS certificates", maxKb: 500, source: IBPS }] as const

export const SPEC_EXAMS = [...new Set(IMAGE_SPECS.map((spec) => spec.exam))]
