import type { Metadata } from "next"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"
import TypingTestClient from "@/components/tools/TypingTestClient"

export const metadata: Metadata = {
  title: "Typing Test for SSC CHSL and CGL: English Speed Practice",
  description: "Practise English typing with every wrong letter marked as you type. See speed, accuracy, a speed chart and your weak keys, or take SSC CHSL and CGL timed tests.",
  alternates: { canonical: "/tools/typing-test" },
}

const FAQ: ToolFaq[] = [
  { q: "What typing speed does SSC CHSL ask for?", a: "The 2026 notice asks LDC and JSA candidates for 35 words a minute in English or 30 in Hindi, in a 10-minute test. It equates 35 words a minute with about 10,500 key depressions an hour. Data Entry Operators need 8,000 key depressions an hour, or 15,000 for the ministries listed in the notice." },
  { q: "What is the data entry test in SSC CGL?", a: "A passage of about 2,000 key depressions in 15 minutes. The 2026 notice says it is compulsory for all posts and qualifying in nature." },
  { q: "How is my speed counted?", a: "Only words typed correctly and in order count. Their letters and spaces are divided by five to get words, the same measure SSC uses. If you skip a word, only that word is lost." },
  { q: "How is accuracy counted?", a: "It is the share of right key presses out of all your key presses. A mistake you corrected with Backspace still counts, so it shows how cleanly you type." },
  { q: "How do I practise the keys I miss?", a: "Finish a test, then press Practise these keys under the keyboard, or choose My weak keys as the text. The count of right and wrong presses for each key stays on your device." },
  { q: "Is this the same as the SSC result?", a: "No. SSC has its own rules for full and half mistakes and its own limits, which this page does not apply. Use it to build speed and accuracy." },
]

export default function Page() {
  return (
    <ToolShell slug="typing-test" title="Typing test" subtitle="See each mistake as you type, practise your weak keys, or take a timed SSC test." disclaimer="This is practice, not an SSC result. Read the skill test rules in your notice." faq={FAQ}>
      <TypingTestClient />
    </ToolShell>
  )
}
