/** The free tools, in the order they are shown. */
export const TOOL_PAGES = [
  { slug: "age-calculator", title: "Universal age calculator", description: "Exact Y-M-D age on any cutoff date plus eligibility for UPSC, SSC, Railway, Banking, Police and Agniveer with category relaxation." },
  { slug: "salary-calculator", title: "Salary explorer (7th + 8th Pay)", description: "Level-wise basic, DA, HRA, TA, NPS and tax to in-hand salary, with an 8th CPC projector and fitment slider." },
  { slug: "photo-resizer", title: "Photo, signature and PDF tools", description: "Resize to 20KB or 50KB SSC specs, compress images and convert to PDF. Runs fully in your browser, private by default." },
  { slug: "eligibility-checker", title: "Eligibility checker", description: "Enter age, qualification and category to instantly see which exam families you can apply for." },
] as const

export type ToolSlug = (typeof TOOL_PAGES)[number]["slug"]
