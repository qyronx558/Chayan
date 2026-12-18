import Link from "next/link"
import { Callout, DocSection, Faq, InfoTable } from "../DocPrimitives"
import type { DocMeta } from "../types"

export const meta: DocMeta = {
  slug: "documents-for-government-job-applications",
  title: "Documents you need for government job applications and verification",
  description: "What to keep ready before you apply, what to carry to document verification, and how to avoid the mismatches that get candidates rejected.",
  group: "guides",
  minutes: 9,
  toc: [
    { id: "before", title: "Before you apply" },
    { id: "uploads", title: "Uploads in the online form" },
    { id: "dv", title: "At document verification" },
    { id: "mismatch", title: "Mismatches that cause rejection" },
    { id: "faq", title: "Questions" },
  ],
}

export default function Body() {
  return (
    <>
      <p className="text-[1.0625rem] leading-relaxed text-ink-2">
        Many candidates clear the exam and then lose the job at document verification (DV) because of one missing or
        mismatched certificate. Getting your documents in order once, before you apply anywhere, saves that pain for every
        recruitment after it.
      </p>

      <DocSection id="before" title="Before you apply">
        <p>Keep a folder, on paper and on your phone, with these documents. Most recruitments ask for some of them.</p>
        <InfoTable
          head={["Document", "Why it is needed", "Tip"]}
          rows={[
            ["10th (matriculation) certificate", "Proof of date of birth and name spelling", "Every form should use the name and birth date exactly as written here"],
            ["12th and degree mark sheets and certificates", "Proof of qualification", "Keep the provisional certificate too if the final one is pending"],
            ["Photo identity proof", "Identity at the exam and at DV", "Aadhaar, voter ID, PAN, passport or driving licence; carry the one you name in the form"],
            ["Category certificate", "SC, ST, OBC (non-creamy layer), EWS claims", "Must be in the format and validity period the notification asks for"],
            ["Disability certificate", "PwBD claims", "Issued by the competent medical authority, showing the percentage"],
            ["Domicile or residence certificate", "State jobs and state reservation", "Issued by your state; some states ask for a recent one"],
            ["Experience certificates", "Posts that need experience", "Must show dates, post and duties, on the employer’s letterhead"],
            ["Ex-servicemen discharge book or certificate", "Ex-servicemen claims", "Carry the original and copies"],
            ["Name-change documents", "If your name differs between documents", "Gazette notification or affidavit, as accepted by the board"],
          ]}
        />
      </DocSection>

      <DocSection id="uploads" title="Uploads in the online form">
        <ul>
          <li><strong>Photograph:</strong> recent, colour, plain light background, face clearly visible, no cap or dark glasses unless the notification allows it. Some boards reject photos older than a set number of months.</li>
          <li><strong>Signature:</strong> on white paper, usually in black or blue ink as the notification says. Signatures in capital letters are rejected by many boards.</li>
          <li><strong>Other uploads:</strong> some forms ask for a thumb impression, a handwritten declaration, or certificates as PDF files.</li>
        </ul>
        <p>
          Size and pixel limits differ between boards and are always in the notification. The{" "}
          <Link href="/tools/photo-resizer">Photo Resizer</Link> resizes and compresses images to the limits you enter, on your
          own device.
        </p>
        <Callout tone="tip" title="Keep the same photo">
          Use the same photograph in the form that you will paste on the admit card or carry to the exam. A different photo can
          cause trouble at identity checks.
        </Callout>
      </DocSection>

      <DocSection id="dv" title="At document verification">
        <ul>
          <li>Originals of every document you claimed in the form, plus two sets of self-attested photocopies.</li>
          <li>The printed application form and the admit card or call letter for DV.</li>
          <li>Several passport-size photographs identical to the uploaded one.</li>
          <li>Any forms the board sends with the call letter, filled in advance (attestation forms, undertakings).</li>
          <li>A photo identity proof, preferably the one named in your application.</li>
        </ul>
      </DocSection>

      <DocSection id="mismatch" title="Mismatches that cause rejection">
        <ol>
          <li><strong>Name spelling</strong> different in the form and the certificates.</li>
          <li><strong>Date of birth</strong> in the form different from the 10th certificate.</li>
          <li><strong>Category certificate</strong> in the wrong format, from the wrong state or issued after the cut-off date.</li>
          <li><strong>Qualification</strong> completed after the date by which the notification required it.</li>
          <li><strong>Percentage or CGPA</strong> entered incorrectly. Use the conversion formula your university prescribes, not your own estimate.</li>
        </ol>
        <Callout tone="important" title="Fix it before you apply">
          If your documents disagree with each other, get them corrected first, or keep the legal proof that links them (such as
          a gazette name change). A board can reject you even when the mistake is small.
        </Callout>
      </DocSection>

      <DocSection id="faq" title="Questions">
        <Faq q="My degree result came after the last date. Can I still apply?">
          <p>Only if the notification allows candidates appearing in the final year, and only if your result is out by the date it names. Read the eligibility section for the exact rule.</p>
        </Faq>
        <Faq q="Do I need attested copies for the online form?">
          <p>Usually not. Attestation is normally needed for the photocopies you carry to document verification. Follow the notification.</p>
        </Faq>
        <Faq q="Can I keep these documents in DigiLocker?">
          <p>DigiLocker documents are legally valid in many places, and some boards accept them. Still carry the originals to document verification unless the call letter says otherwise.</p>
        </Faq>
      </DocSection>
    </>
  )
}
