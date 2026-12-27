import type { ExamEventKindName } from "./stage"

export interface ExamGuidance {
  needed: string
  steps: string[]
}

/** The same few steps apply to every organiser; the official page always comes first. */
export const EXAM_GUIDANCE: Record<ExamEventKindName, ExamGuidance> = {
  RESULT: {
    needed: "Your roll number, and usually your roll code, registration number or date of birth, as printed on the admit card.",
    steps: ["Open the official website.", "Choose the result link of this exam and year.", "Enter the details from your admit card.", "Check your name, subjects and marks.", "Save or print a copy until you get the original marksheet."],
  },
  ADMIT_CARD: {
    needed: "Your registration or application number, and your date of birth or password.",
    steps: ["Open the official website.", "Choose the admit card link of this exam.", "Log in with your registration details.", "Check your name, photo, centre and reporting time.", "Print it and take it to the centre with a photo ID."],
  },
  ANSWER_KEY: {
    needed: "Your registration number and password or date of birth. Your question booklet or response sheet helps you compare.",
    steps: ["Open the official website.", "Choose the answer key link for your paper and set.", "Compare it with your answers.", "Raise objections before the closing date if a key is wrong."],
  },
  NOTIFICATION: {
    needed: "Your education certificates, photo, signature, ID and category certificate, if you have one.",
    steps: ["Open the official website.", "Read the full notification, mainly age, qualification and fee.", "Note the opening and last dates.", "Fill in the form early and save a copy."],
  },
  EXAM: {
    needed: "Your printed admit card and the photo ID named on it.",
    steps: ["Check the official schedule for your date and shift.", "Print your admit card.", "Visit or look up the centre before the exam day.", "Arrive by the reporting time printed on the admit card."],
  },
}
