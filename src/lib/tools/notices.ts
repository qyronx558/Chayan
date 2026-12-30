import type { RuleSource } from "@/lib/tools/source"

const CHECKED_ON = "2026-12-30"
const SSC_FILES = "https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards"
const IBPS_FILES = "https://www.ibps.in/wp-content/uploads"

const source = (label: string, url: string, reviewBy: string): RuleSource => ({ label, url, checkedOn: CHECKED_ON, reviewBy })

/** The official notices our exam rules were read in. Review each when the next one is due. */
export const NOTICES = {
  cse: source("UPSC notice 05/2026-CSE", "https://www.upsc.gov.in/uploads/2026/05/Civil-Services-Preliminary-Examination-2026-Notice-E.pdf", "2027-02-01"),
  cgl: source("SSC CGL 2026 notice", `${SSC_FILES}/Notice_of_adv_cgl_2026.pdf`, "2027-05-01"),
  chsl: source("SSC CHSL 2026 notice", `${SSC_FILES}/Notice_of_adv_chsl_2026.pdf`, "2027-06-01"),
  steno: source("SSC Stenographer 2026 notice", `${SSC_FILES}/Notice_of_adv_steno_2026.pdf`, "2027-04-01"),
  policeSi: source("SSC Sub-Inspector 2026 notice", `${SSC_FILES}/Notice_of_adv_CAPF_2026.pdf`, "2027-06-01"),
  ibpsPo: source("IBPS CRP PO/MT-XVI notification", `${IBPS_FILES}/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf`, "2027-06-01"),
  ibpsCsa: source("IBPS CRP CSA-XVI notification", `${IBPS_FILES}/Notification_CRP_CSA_XVI-Final.pdf`, "2027-07-01"),
} as const
