import type { RuleSource } from "@/lib/tools/source"

const CHECKED_ON = "2026-12-30"
const REVIEW_BY = "2027-12-30"

export const DOWRY_SOURCES = {
  act: { label: "Dowry Prohibition Act, 1961, Delhi government", url: "https://wcd.delhi.gov.in/hi/node/1438", checkedOn: CHECKED_ON, reviewBy: REVIEW_BY },
  sanhita: { label: "Bharatiya Nyaya Sanhita, 2023, Gazette of India", url: "https://egazette.gov.in/WriteReadData/2023/250883.pdf", checkedOn: CHECKED_ON, reviewBy: REVIEW_BY },
} as const satisfies Record<string, RuleSource>

/** What families are usually judged by. No answer changes the result, so none carries a number. */
export const GROOM_QUESTIONS = [
  { id: "job", label: "His work", options: ["Government job", "Private job", "Business or farming", "Doctor or engineer", "Preparing for exams", "No job now"], reason: "Whatever his work is, the bride's family owes nothing for it." },
  { id: "study", label: "His education", options: ["School", "Graduate", "Post graduate", "Professional degree"], reason: "His family chose to pay for his studies. That is not a bill for someone else." },
  { id: "income", label: "His family's income", options: ["Low", "Middle", "High"], reason: "Rich or poor, no family may ask for money because of a marriage." },
  { id: "property", label: "House or land", options: ["None", "House", "Land", "House and land"], reason: "What his family owns gives it no claim on what hers owns." },
  { id: "home", label: "Where he lives", options: ["Village", "Small town", "Big city", "Abroad"], reason: "A pin code is an address. It is not a price tag." },
  { id: "vehicle", label: "His vehicle", options: ["None", "Bicycle", "Bike", "Car"], reason: "If he wants a better one, the showroom offers him a loan too." },
  { id: "kitchen", label: "Can he cook?", options: ["Only tea", "Noodles", "Full meals", "Orders in"], reason: "A useful skill in any home. Still not something her father pays for." },
  { id: "chores", label: "Housework", options: ["Does his share", "Sometimes", "Never tried"], reason: "Sharing the work is worth a lot in a marriage, and it costs nothing." },
  { id: "looks", label: "His looks", options: ["Hero", "Smart", "Simple", "Mother says hero"], reason: "Good looks are a gift already. No second gift is due." },
  { id: "relatives", label: "What relatives say", options: ["He is a catch", "Others got more", "We want nothing, but"], reason: "Relatives can give opinions for free. A demand from them is a crime as well." },
  { id: "bride", label: "The bride's work", options: ["Student", "Working", "At home", "Looking for a job"], reason: "She is a partner in the marriage. Her job, or not having one, sets no price." },
] as const

export type GroomQuestion = (typeof GROOM_QUESTIONS)[number]["id"]

export const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
] as const
export type YesNo = (typeof YES_NO)[number]["value"]

export interface GiftAnswers {
  /** The groom's side asked, hinted or set a condition. */
  isAsked?: YesNo
  /** It was settled as a part of fixing the marriage. */
  isAgreed?: YesNo
  /** It is written in the signed list of presents. */
  isListed?: YesNo
  /** It is customary and within what the family can afford. */
  isModest?: YesNo
}

export type GiftVerdict = "demand" | "dowry" | "unclear" | "allowed"

/** Sections 2, 3(2) and 4 of the Act. Null until there are enough answers. */
export function judgeGift({ isAsked, isAgreed, isListed, isModest }: GiftAnswers): GiftVerdict | null {
  if (isAsked === "yes") return "demand"
  if (!isAsked) return null
  if (isAgreed === "yes") return "dowry"
  if (!isAgreed || !isListed || !isModest) return null
  return isListed === "yes" && isModest === "yes" ? "allowed" : "unclear"
}

/** Section 3: not less than 15,000 rupees or the value of the dowry, whichever is more. */
export const minimumFine = (value: number): number => Math.max(15_000, value)

export const RETIREMENT_AGE = 60

/** All he can earn until he retires, with the same raise every year, in whole rupees. */
export function ownEarnings(monthlyPay: number, age: number, yearlyRaisePercent: number): number {
  let total = 0
  let pay = monthlyPay * 12
  for (let year = age; year < RETIREMENT_AGE; year++) {
    total += pay
    pay *= 1 + yearlyRaisePercent / 100
  }
  return Math.round(total)
}

/** Equal monthly instalments on a loan, in whole rupees. */
export function monthlyInstalment(amount: number, yearlyPercent: number, years: number): number {
  const months = years * 12
  const rate = yearlyPercent / 1200
  if (rate === 0) return Math.ceil(amount / months)
  return Math.ceil((amount * rate) / (1 - (1 + rate) ** -months))
}

export const HELPLINES = [
  { number: "112", name: "Emergency", detail: "Police, fire and ambulance, when someone is in danger now" },
  { number: "181", name: "Women helpline", detail: "Links a woman to police, hospital, shelter and legal help" },
  { number: "14490", name: "National Commission for Women", detail: "24 hours, for complaints and support" },
  { number: "15100", name: "Free legal aid (NALSA)", detail: "Free legal help for every woman, whatever her income" },
] as const
