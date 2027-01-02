import type { Metadata } from "next"
import PhotoResizerClient from "@/components/tools/PhotoResizerClient"
import { ToolShell, type ToolFaq } from "@/components/tools/ToolShell"

export const metadata: Metadata = {
  title: "Photo and Signature Resizer for IBPS, SSC and UPSC Forms",
  description: "Crop and resize a photo, signature, thumb impression or declaration to the exact pixels and KB for IBPS, SSC and UPSC forms. Works in your browser, nothing is uploaded.",
  alternates: { canonical: "/tools/photo-resizer" },
}

const FAQ: ToolFaq[] = [
  { q: "Is my photo uploaded?", a: "No. Your browser does all the work on your own device. The photo is never sent to ChayanJobs or anyone else." },
  { q: "Why is there no SSC photo size?", a: "SSC takes your photo live in its form for CGL and CHSL, so there is no photo file to upload. You still upload a signature of 10 to 20 KB." },
  { q: "The form says my file is too small. What now?", a: "Many forms have a minimum size as well as a maximum. Choose the exam, or type both limits, and the file will land between them. The picture itself does not change." },
  { q: "What does “Clean the paper” do?", a: "It turns grey or shadowed paper white and makes the ink darker. It does not change the shape of your signature. Turn it off if thin strokes disappear." },
]

export default function Page() {
  return (
    <ToolShell slug="photo-resizer" title="Photo and signature resizer" subtitle="Get the exact size and KB your form asks for, without uploading your photo anywhere." disclaimer="Exams change their sizes. Compare with the instructions in your form before you upload, and use only a recent, true photo of yourself." faq={FAQ}>
      <PhotoResizerClient />
    </ToolShell>
  )
}
