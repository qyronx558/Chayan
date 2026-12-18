import { BookOpen, ClipboardCheck, FolderCheck } from "lucide-react"
import { ChecklistSheet } from "@/components/shared/ChecklistSheet"
import { SidePanel } from "@/components/shared/SidePanel"

/* Helper buttons shown at the top of the exam-update lists. */

const EXAM_DAY = [
  { id: "print", label: "Two printed copies of the admit card" },
  { id: "id", label: "Original photo ID, such as Aadhaar, PAN or voter ID" },
  { id: "photos", label: "Two passport photos, same as in the form" },
  { id: "pens", label: "Two black ballpoint pens" },
  { id: "centre", label: "I know where the centre is and how long it takes" },
  { id: "rules", label: "I have read the instructions on the card" },
  { id: "alarm", label: "Alarm is set" },
  { id: "sleep", label: "A full night of sleep" },
]

export function ExamDayChecklist() {
  return (
    <ChecklistSheet storageKey="ChayanJobs_exam_bag_v1" title="Exam day checklist" items={EXAM_DAY} doneText="All packed. Good luck!">
      <button type="button" className="cj-btn cj-btn-outline !px-4">
        <ClipboardCheck className="h-4 w-4" aria-hidden />
        Exam day checklist
      </button>
    </ChecklistSheet>
  )
}

const ADMISSION_DOCS = [
  { id: "10th", label: "10th marksheet and certificate" },
  { id: "12th", label: "12th marksheet" },
  { id: "grad", label: "Graduation marksheets (for PG)" },
  { id: "tc", label: "Transfer certificate (TC)" },
  { id: "migration", label: "Migration certificate" },
  { id: "caste", label: "Caste or EWS certificate, if any" },
  { id: "domicile", label: "Domicile certificate" },
  { id: "photo", label: "Passport photos, white background" },
  { id: "sign", label: "Scanned signature" },
  { id: "aadhaar", label: "Aadhaar card" },
]

export function AdmissionDocuments() {
  return (
    <ChecklistSheet storageKey="ChayanJobs_admission_docs_v1" title="Documents to keep ready" items={ADMISSION_DOCS} doneText="All documents are ready.">
      <button type="button" className="cj-btn cj-btn-outline !px-4">
        <FolderCheck className="h-4 w-4" aria-hidden />
        Documents checklist
      </button>
    </ChecklistSheet>
  )
}

const STUDY_TIPS = [
  "Print the syllabus and keep it where you study.",
  "Mark the topics asked most in the last three years and start there.",
  "Plan by week, not by day, and keep Sundays for revision.",
  "Tick topics off as you finish them.",
]

export function StudyTips() {
  return (
    <SidePanel
      title="How to use a syllabus"
      trigger={
        <button type="button" className="cj-btn cj-btn-outline !px-4">
          <BookOpen className="h-4 w-4" aria-hidden />
          Study tips
        </button>
      }
    >
      <ol className="mt-5 list-decimal space-y-3 pl-5 marker:font-semibold marker:text-muted-foreground">
        {STUDY_TIPS.map((tip) => (
          <li key={tip} className="pl-1">
            {tip}
          </li>
        ))}
      </ol>
      <p className="mt-5 text-muted-foreground">Open any syllabus here to tick its topics off.</p>
    </SidePanel>
  )
}
