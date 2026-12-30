/** The free tools, in the order they are shown. Every group holds the same number, so menus stay even. */
export const TOOL_GROUPS = ["Can I apply?", "Files for the form", "Exam practice", "Marks and pay"] as const

export type ToolGroup = (typeof TOOL_GROUPS)[number]

interface ToolPage {
  slug: string
  title: string
  /** Short name for menus and buttons. */
  name: string
  summary: string
  description: string
  group: ToolGroup
}

export const TOOL_PAGES = [
  { slug: "eligibility-checker", group: "Can I apply?", title: "Eligibility checker", name: "Eligibility", summary: "Jobs you can apply for", description: "Enter your birth date, category and qualification to see which open government jobs and major exams you can apply for, with the reason for each." },
  { slug: "age-calculator", group: "Can I apply?", title: "Age calculator", name: "Age", summary: "Age on the cut-off date", description: "Your exact age on any cut-off date, the birth dates an exam allows, and the last day you stay under its age limit." },
  { slug: "photo-resizer", group: "Files for the form", title: "Photo and signature resizer", name: "Photo", summary: "The exact pixels and KB", description: "Crop and resize a photo, signature, thumb impression or declaration to the size and KB range printed in the IBPS, SSC and UPSC instructions." },
  { slug: "document-kit", group: "Files for the form", title: "PDF maker for forms", name: "PDF", summary: "Join, turn and compress", description: "Turn photos into a PDF, join PDFs, remove or rotate pages and bring the file under a KB limit. Your files stay on your device." },
  { slug: "typing-test", group: "Exam practice", title: "Typing test", name: "Typing test", summary: "Practise at SSC speeds", description: "Practise English typing with the time and speed of the SSC CHSL and CGL skill tests, and see your speed, accuracy and past results." },
  { slug: "marks-calculator", group: "Exam practice", title: "Exam marks calculator", name: "Exam marks", summary: "Score with negative marking", description: "Enter right and wrong answers to get your SSC or IBPS marks after negative marking, part by part, using the scheme in the notice." },
  { slug: "percentage-calculator", group: "Marks and pay", title: "Percentage and CGPA calculator", name: "Percentage", summary: "Marks or CGPA to percent", description: "Turn semester marks or a CGPA into the percentage a form asks for, and see if it reaches 50, 55 or 60 percent without rounding up." },
  { slug: "salary-calculator", group: "Marks and pay", title: "Salary explorer", name: "Salary", summary: "In-hand pay by level", description: "Monthly in-hand pay for central government pay levels 1 to 14 with current DA, HRA, transport allowance, pension, CGHS and income tax." },
] as const satisfies readonly ToolPage[]

/** Awareness, not a form tool, so it stands outside the groups. */
export const DOWRY_PAGE = { slug: "dowry-calculator", title: "Dowry calculator", description: "Fill in the groom's details, press Predict and watch what happens. Then see what the law says and where to get help." } as const

export const ALL_TOOL_PAGES = [...TOOL_PAGES, DOWRY_PAGE] as const

export type ToolSlug = (typeof ALL_TOOL_PAGES)[number]["slug"]

export const toolsInGroup = (group: ToolGroup) => TOOL_PAGES.filter((tool) => tool.group === group)
