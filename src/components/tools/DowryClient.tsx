"use client"

import { useCallback, useMemo, useState, type FormEvent } from "react"
import { Phone, Share2 } from "lucide-react"
import { DowryFilm } from "@/components/tools/dowry/DowryFilm"
import { FilmCredits } from "@/components/tools/dowry/FilmCredits"
import { ChoiceGroup, EmptyResult, Field, SelectInput, Slider, TextInput, ToolButton, ToolColumns } from "@/components/tools/fields"
import { SourceNote, VerdictLabel } from "@/components/tools/verdict"
import { useToday } from "@/hooks/useToday"
import { DOWRY_SOURCES, GROOM_QUESTIONS, HELPLINES, judgeGift, minimumFine, monthlyInstalment, ownEarnings, RETIREMENT_AGE, YES_NO, type GiftAnswers, type GiftVerdict, type GroomQuestion } from "@/lib/tools/dowry"
import { filmScenes } from "@/lib/tools/dowry-film"
import type { Verdict } from "@/lib/tools/person"

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`
const digitsOnly = (text: string) => text.replace(/\D/g, "").slice(0, 9)

type Answers = Partial<Record<GroomQuestion, string>>

function ZeroResult({ answers, onReplay }: { answers: Answers; onReplay: () => void }) {
  const [isCopied, setIsCopied] = useState(false)

  async function share() {
    const url = `${location.origin}/tools/dowry-calculator`
    const text = "I pressed Predict on the dowry calculator. See what happened to the groom!"
    try {
      if (navigator.share) return await navigator.share({ text, url })
      await navigator.clipboard.writeText(`${text} ${url}`)
      setIsCopied(true)
    } catch {
      // The person closed the share sheet, or the browser blocks copying.
    }
  }

  return (
    <div className="space-y-4">
      <div role="status" className="tool-solid p-6 sm:p-8">
        <p className="font-medium">Predicted dowry</p>
        <p className="mt-1 text-7xl font-bold leading-none tracking-tight tabular-nums sm:text-8xl">₹0</p>
        <p className="mt-4 text-xl font-bold">And free stay in jail: 6 months to 2 years, only for asking</p>
        <p className="mt-2 max-w-xl leading-relaxed">The film is a joke. The law is not. Marry the person, not the car. If someone asks you for dowry, call 181 or 112.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <ToolButton onClick={share}>
          <Share2 className="h-4 w-4" aria-hidden />
          {isCopied ? "Copied" : "Share with your family"}
        </ToolButton>
        <ToolButton look="outline" onClick={onReplay}>
          Watch again
        </ToolButton>
      </div>
      <ul className="cj-card divide-y px-5">
        {GROOM_QUESTIONS.map(({ id, label, reason }) => (
          <li key={id} className="flex items-start justify-between gap-5 py-3.5">
            <span className="min-w-0">
              <b className="block text-foreground">
                {label}: {answers[id]}
              </b>
              <span className="text-[0.9375rem] leading-snug text-muted-foreground">{reason}</span>
            </span>
            <b className="shrink-0 tabular-nums text-foreground">+ ₹0</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Predictor() {
  const [answers, setAnswers] = useState<Answers>({})
  const [step, setStep] = useState<"form" | "film" | "result">("form")
  const [hasTried, setHasTried] = useState(false)
  const scenes = useMemo(() => filmScenes(answers), [answers])
  const showResult = useCallback(() => setStep("result"), [])
  const missing = GROOM_QUESTIONS.filter(({ id }) => !answers[id]).length

  function predict(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setHasTried(true)
    if (missing === 0) return setStep("film")
    event.currentTarget.querySelector<HTMLSelectElement>("select[aria-invalid]")?.focus()
  }

  return (
    <ToolColumns
      inputsLabel="About the match"
      inputs={
        <form onSubmit={predict} noValidate>
          <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
            {GROOM_QUESTIONS.map(({ id, label, options }) => (
              <Field key={id} label={label} error={hasTried && !answers[id] ? "Choose one" : undefined}>
                {(props) => (
                  <SelectInput {...props} disabled={step === "film"} value={answers[id] ?? ""} onChange={(event) => setAnswers({ ...answers, [id]: event.target.value })}>
                    <option value="" disabled>
                      Choose
                    </option>
                    {options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            ))}
          </div>
          {hasTried && missing > 0 && (
            <p role="alert" className="mt-4 text-[0.9375rem] font-medium text-brick">
              {missing} {missing === 1 ? "answer is" : "answers are"} missing.
            </p>
          )}
          <ToolButton type="submit" className="mt-5 w-full" disabled={step === "film"}>
            Predict dowry
          </ToolButton>
          <p className="mt-2 text-center text-[0.8125rem] text-muted-foreground">Just for fun. It plays a short film with sound.</p>
        </form>
      }
    >
      {step === "form" && <EmptyResult title="Ready for your prediction?">Fill in all the details and press Predict dowry.</EmptyResult>}
      {step === "film" && <DowryFilm scenes={scenes} onEnd={showResult} />}
      {step === "result" && <ZeroResult answers={answers} onReplay={() => setStep("film")} />}
      {step !== "form" && <FilmCredits />}
    </ToolColumns>
  )
}

/** The one number that does change: what he can earn without asking anyone. */
function OwnEarnings() {
  const [payText, setPayText] = useState("")
  const [age, setAge] = useState(28)
  const [raise, setRaise] = useState(5)
  const pay = Number(payText)
  return (
    <section aria-labelledby="own-earnings" className="mt-14">
      <h2 id="own-earnings" className="cj-h2">
        What can he earn by himself?
      </h2>
      <p className="mt-2 text-muted-foreground">Enter his pay to see how much he can make without asking anyone.</p>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-7">
        <div className="cj-card space-y-5 p-5">
          <Field label="His monthly pay, in rupees">
            {(props) => <TextInput {...props} inputMode="numeric" autoComplete="off" value={payText && pay.toLocaleString("en-IN")} onChange={(event) => setPayText(digitsOnly(event.target.value))} />}
          </Field>
          <Slider label="His age" valueText={`${age} years`} min={21} max={RETIREMENT_AGE - 1} value={age} onChange={(event) => setAge(Number(event.target.value))} />
          <Slider label="Raise each year" valueText={`${raise}%`} min={0} max={15} value={raise} onChange={(event) => setRaise(Number(event.target.value))} />
        </div>
        <div role="status" className="tool-soft p-6 sm:p-8">
          {pay > 0 ? (
            <>
              <p className="font-medium text-muted-foreground">His own earnings by age {RETIREMENT_AGE}</p>
              <p className="mt-1 break-words text-4xl font-bold tracking-tight tabular-nums text-foreground sm:text-5xl">{rupees(ownEarnings(pay, age, raise))}</p>
              <p className="mt-3 leading-relaxed text-foreground">He can pay for his own car. Dowry stays ₹0.</p>
              <p className="mt-1 text-sm text-muted-foreground">An estimate before tax, if he works every month until {RETIREMENT_AGE}.</p>
            </>
          ) : (
            <p className="text-lg font-bold text-foreground">Enter his monthly pay</p>
          )}
        </div>
      </div>
    </section>
  )
}

const GIFT_VERDICTS: Record<GiftVerdict, { verdict: Verdict; label: string; text: string }> = {
  demand: { verdict: "no", label: "This is a dowry demand", text: "Asking is a crime by itself, even if nothing was paid. Section 4 sets jail from 6 months to 2 years and a fine of up to ₹10,000. Hints and conditions count too, since the law covers indirect demands." },
  dowry: { verdict: "no", label: "This is likely dowry", text: "Property given or promised in connection with the marriage is dowry under section 2, whether it is given before, at or after the wedding. Both giving and taking are punished under section 3." },
  unclear: { verdict: "check", label: "This can be a problem", text: "A present that is not in the written list, or is too big for the family's means, can lose the protection of section 3(2). Write the list, have the bride and the groom sign it, and keep the value modest. Ask a lawyer if you are unsure." },
  allowed: { verdict: "fits", label: "The law allows this present", text: "Presents given freely at the wedding are allowed when they are written in the list. Those from the bride's side must also be customary and not excessive for the family's means." },
}

const GIFT_QUESTIONS: { id: keyof GiftAnswers; label: string }[] = [
  { id: "isAsked", label: "Did his side ask for it, hint at it or make it a condition?" },
  { id: "isAgreed", label: "Was it settled as part of fixing the marriage?" },
  { id: "isListed", label: "Is it in a written list of presents signed by the bride and the groom?" },
  { id: "isModest", label: "Is it customary, and easy for the family to afford?" },
]

function GiftCheck() {
  const today = useToday()
  const [answers, setAnswers] = useState<GiftAnswers>({})
  const result = judgeGift(answers)
  // Later questions matter only when the earlier answers leave it open.
  const asked = answers.isAsked === "no" ? (answers.isAgreed === "no" ? 4 : 2) : 1
  return (
    <section aria-labelledby="gift-check" className="mt-14">
      <h2 id="gift-check" className="cj-h2">
        Is it a gift or dowry?
      </h2>
      <p className="mt-2 text-muted-foreground">Think of one thing: cash, gold, a car, furniture, the wedding cost, or money asked for later.</p>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2 lg:gap-7">
        <div className="cj-card space-y-5 p-5">
          {GIFT_QUESTIONS.slice(0, asked).map(({ id, label }) => (
            <ChoiceGroup key={id} label={label} options={YES_NO} value={answers[id]} onChange={(value) => setAnswers({ ...answers, [id]: value })} />
          ))}
        </div>
        <div role="status" className="tool-soft p-5 sm:p-6">
          {result ? (
            <>
              <VerdictLabel verdict={GIFT_VERDICTS[result].verdict}>{GIFT_VERDICTS[result].label}</VerdictLabel>
              <p className="mt-3 leading-relaxed text-foreground">{GIFT_VERDICTS[result].text}</p>
            </>
          ) : (
            <p className="text-lg font-bold text-foreground">Answer the questions to see what the law says</p>
          )}
          <SourceNote source={DOWRY_SOURCES.act} today={today} className="mt-4" />
        </div>
      </div>
    </section>
  )
}

function DemandCost() {
  const [amountText, setAmountText] = useState("")
  const [rate, setRate] = useState(12)
  const [years, setYears] = useState(5)
  const amount = Number(amountText)
  const instalment = monthlyInstalment(amount, rate, years)
  const rows = [
    { label: "Least fine for giving or taking it", value: rupees(minimumFine(amount)), note: "₹15,000 or the value of the dowry, whichever is more (section 3)" },
    { label: "Jail for giving or taking it", value: "5 years or more", note: "A court can go lower only for special reasons it writes down" },
    { label: "If her family borrows it", value: `${rupees(instalment)} a month`, note: `For ${years} years at ${rate}% a year` },
    { label: "Total they pay back", value: rupees(instalment * years * 12), note: `${rupees(instalment * years * 12 - amount)} of it is interest` },
  ]
  return (
    <section aria-labelledby="demand-cost" className="mt-14">
      <h2 id="demand-cost" className="cj-h2">
        Has someone named an amount?
      </h2>
      <p className="mt-2 text-muted-foreground">Enter what they asked for to see what it costs, in law and in money. It stays on this page.</p>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-7">
        <div className="cj-card space-y-5 p-5">
          <Field label="Amount asked for, in rupees">
            {(props) => <TextInput {...props} inputMode="numeric" autoComplete="off" value={amountText && amount.toLocaleString("en-IN")} onChange={(event) => setAmountText(digitsOnly(event.target.value))} />}
          </Field>
          <Slider label="Loan interest" valueText={`${rate}% a year`} min={6} max={36} value={rate} onChange={(event) => setRate(Number(event.target.value))} />
          <Slider label="Years to repay" valueText={`${years} ${years === 1 ? "year" : "years"}`} min={1} max={15} value={years} onChange={(event) => setYears(Number(event.target.value))} />
        </div>
        {amount > 0 ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            {rows.map(({ label, value, note }) => (
              <div key={label} className="cj-card p-5">
                <dt className="font-medium text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums text-foreground">{value}</dd>
                <dd className="mt-1 text-sm text-muted-foreground">{note}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="tool-soft px-5 py-8 text-lg font-bold text-foreground">Enter the amount they asked for</p>
        )}
      </div>
    </section>
  )
}

function GetHelp() {
  return (
    <section aria-labelledby="get-help" className="mt-14">
      <h2 id="get-help" className="cj-h2">
        Get help
      </h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {HELPLINES.map(({ number, name, detail }) => (
          <li key={number}>
            <a href={`tel:${number}`} className="cj-card cj-card-link block h-full p-5">
              <span className="flex items-center gap-2 text-3xl font-bold tabular-nums text-foreground">
                <Phone className="h-5 w-5 text-[var(--tool-ink)]" aria-hidden />
                {number}
              </span>
              <span className="mt-2 block font-semibold text-foreground">{name}</span>
              <span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted-foreground">{detail}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function DowryClient() {
  return (
    <>
      <Predictor />
      <OwnEarnings />
      <GiftCheck />
      <DemandCost />
      <GetHelp />
    </>
  )
}
