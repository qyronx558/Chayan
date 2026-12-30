import type { RuleSource } from "@/lib/tools/source"

const CHECKED_ON = "2026-12-30"
/** The next DA order is due by March; every other pay order is read again with it. */
const REVIEW_BY = "2027-03-31"

const source = (label: string, url: string): RuleSource => ({ label, url, checkedOn: CHECKED_ON, reviewBy: REVIEW_BY })

export const PAY_SOURCES = {
  da: source("Cabinet decision on DA, 28 October 2026 (PIB)", "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2329485"),
  hra: source("HRA order 2/5/2017-E.II(B), Finance Ministry", "https://finance.py.gov.in/sites/default/files/hra23aug18.pdf"),
  transport: source("Transport allowance order 21/5/2017-E.II(B), Finance Ministry (copy)", "https://www.staffnews.in/2017/07/7th-cpc-transport-allowance-wef.html"),
  health: source("CGHS card FAQ, Health Ministry", "https://cghs.mohfw.gov.in/CGHSGrievance/FormFlowXACTION?hmode=ftpFileDownload&fileName=25042025103702_-FAQs-on-CGHS-Cards-.pdf&folderName=Circular&isGlobal=1"),
  insurance: source("CGEGIS rates, CAG report 5 of 2026", "https://cag.gov.in/webroot/uploads/download_audit_report/2026/5of2026UGEnglish-069ce38b4a151b0.15050638.pdf"),
  pension: source("UPS questions and answers, Finance Ministry", "https://financialservices.gov.in/sites/default/files/ups/2026-01/FAQs-UPS.pdf"),
  tax: source("Finance Bill 2026 memorandum, tax year 2026-27", "https://www.indiabudget.gov.in/doc/memo.pdf"),
  eighthCommission: source("8th Pay Commission terms of reference (PIB)", "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2183289"),
} as const

export const DA_RATE = { percent: 63, since: "2026-07-01" } as const

export interface PayLevel {
  level: string
  entry: number
  /** Number of yearly steps in the level. */
  steps: number
  group: "A" | "B" | "C"
}

/** 7th Pay Commission pay matrix. Steps after the first are 3% each, see `payStep`. */
export const PAY_LEVELS: PayLevel[] = [
  { level: "1", entry: 18000, steps: 40, group: "C" },
  { level: "2", entry: 19900, steps: 40, group: "C" },
  { level: "3", entry: 21700, steps: 40, group: "C" },
  { level: "4", entry: 25500, steps: 40, group: "C" },
  { level: "5", entry: 29200, steps: 40, group: "C" },
  { level: "6", entry: 35400, steps: 40, group: "B" },
  { level: "7", entry: 44900, steps: 40, group: "B" },
  { level: "8", entry: 47600, steps: 40, group: "B" },
  { level: "9", entry: 53100, steps: 40, group: "B" },
  { level: "10", entry: 56100, steps: 40, group: "A" },
  { level: "11", entry: 67700, steps: 39, group: "A" },
  { level: "12", entry: 78800, steps: 34, group: "A" },
  { level: "13", entry: 123100, steps: 20, group: "A" },
  { level: "13A", entry: 131100, steps: 18, group: "A" },
  { level: "14", entry: 144200, steps: 15, group: "A" },
]

/** Example posts printed with their level in SSC notices. */
export const LEVEL_POSTS: Record<string, string> = {
  "2": "Lower Division Clerk, Junior Secretariat Assistant (SSC CHSL)",
  "3": "Constable (SSC GD)",
  "4": "Data Entry Operator (SSC CHSL), Tax Assistant (SSC CGL)",
  "5": "Auditor, Accountant (SSC CGL)",
  "6": "Sub Inspector (NIA), Statistical Investigator (SSC CGL)",
  "7": "Inspector of Income Tax (SSC CGL)",
  "8": "Assistant Audit Officer (SSC CGL)",
}

export type CityClass = "X" | "Y" | "Z"

export const HRA_RULES: Record<CityClass, { percent: number; minimum: number }> = {
  X: { percent: 30, minimum: 5400 },
  Y: { percent: 20, minimum: 3600 },
  Z: { percent: 10, minimum: 1800 },
}

export const X_CITIES = ["Ahmedabad", "Bengaluru", "Chennai", "Delhi", "Hyderabad", "Kolkata", "Mumbai", "Pune"]

export const Y_CITIES = [
  "Agra", "Ajmer", "Aligarh", "Amravati", "Amritsar", "Asansol", "Aurangabad", "Bareilly", "Belgaum", "Bhavnagar", "Bhiwandi", "Bhopal", "Bhubaneswar", "Bikaner", "Bokaro Steel City",
  "Chandigarh", "Coimbatore", "Cuttack", "Dehradun", "Dhanbad", "Durg-Bhilai Nagar", "Durgapur", "Erode", "Faridabad", "Firozabad", "Ghaziabad", "Gorakhpur", "Gulbarga", "Guntur", "Gurgaon", "Guwahati", "Gwalior",
  "Hubli-Dharwad", "Indore", "Jabalpur", "Jaipur", "Jalandhar", "Jammu", "Jamnagar", "Jamshedpur", "Jhansi", "Jodhpur", "Kannur", "Kanpur", "Kochi", "Kolhapur", "Kollam", "Kota", "Kozhikode",
  "Lucknow", "Ludhiana", "Madurai", "Malappuram", "Malegaon", "Mangalore", "Meerut", "Moradabad", "Mysore", "Nagpur", "Nanded-Waghala", "Nashik", "Nellore", "Noida", "Patna", "Prayagraj (Allahabad)", "Puducherry",
  "Raipur", "Rajkot", "Ranchi", "Rourkela", "Saharanpur", "Salem", "Sangli", "Siliguri", "Solapur", "Srinagar", "Surat", "Thiruvananthapuram", "Thrissur", "Tiruchirappalli", "Tiruppur", "Ujjain",
  "Vadodara", "Varanasi", "Vasai-Virar", "Vijayawada", "Visakhapatnam", "Warangal",
]

/** Paid at the Delhi rate by special order, although listed under Y. */
export const DELHI_RATE_CITIES = ["Faridabad", "Ghaziabad", "Gurgaon", "Noida"]

/** Paid at the Y rate by special order. */
export const Y_RATE_BY_ORDER = ["Goa", "Jalandhar Cantt", "Mohali", "Panchkula", "Port Blair", "Shillong"]

export const HIGH_TRANSPORT_CITIES = [
  "Ahmedabad", "Bengaluru", "Chennai", "Coimbatore", "Delhi", "Ghaziabad", "Hyderabad", "Indore", "Jaipur", "Kanpur", "Kochi", "Kolkata", "Kozhikode", "Lucknow", "Mumbai", "Nagpur", "Patna", "Pune", "Surat",
]

/** Monthly transport allowance before DA. */
export const TRANSPORT_RULES = { low: { high: 1350, other: 900 }, middle: { high: 3600, other: 1800 }, top: { high: 7200, other: 3600 } } as const
/** Levels 1 and 2 move to the middle rate from this basic pay. */
export const LOW_LEVEL_MIDDLE_RATE_FROM = 24200

export const HEALTH_RULES = [
  { upToLevel: 5, amount: 250 },
  { upToLevel: 6, amount: 450 },
  { upToLevel: 11, amount: 650 },
  { upToLevel: Infinity, amount: 1000 },
] as const

export const INSURANCE_RULES = { A: 120, B: 60, C: 30 } as const

/** The same 10% of basic pay plus DA under NPS and UPS. */
export const PENSION_PERCENT = 10

export const TAX_RULES = {
  standardDeduction: 75_000,
  rebateUpTo: 1_200_000,
  /** Rate up to one crore, which is above every pay level here. */
  surcharge: { above: 5_000_000, percent: 10 },
  cessPercent: 4,
  slabs: [
    { upTo: 400_000, percent: 0 },
    { upTo: 800_000, percent: 5 },
    { upTo: 1_200_000, percent: 10 },
    { upTo: 1_600_000, percent: 15 },
    { upTo: 2_000_000, percent: 20 },
    { upTo: 2_400_000, percent: 25 },
    { upTo: Infinity, percent: 30 },
  ],
} as const
