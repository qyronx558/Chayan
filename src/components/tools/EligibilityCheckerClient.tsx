"use client"

import { useMemo } from "react"
import { Briefcase, GraduationCap } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ExamMatches } from "@/components/tools/ExamMatches"
import { EmptyResult, Field, SelectInput, ToolColumns } from "@/components/tools/fields"
import { JobMatches } from "@/components/tools/JobMatches"
import { BirthField, DetailsPrivacy, GroupFields, useBirth } from "@/components/tools/PersonFields"
import { useOpenJobs, type OpenJobsState } from "@/components/tools/useOpenJobs"
import { useToday } from "@/hooks/useToday"
import { toSlug } from "@/lib/locations"
import { INDIAN_STATES_28 } from "@/lib/states"
import { updateDetails, useToolDetails } from "@/lib/tools/device-details"
import { STUDY_LEVELS, type Person, type StudyLevel } from "@/lib/tools/person"

const TAB = "h-11 flex-1 gap-2 rounded-full px-4 text-[0.9375rem] font-semibold data-[state=active]:bg-[var(--tool)] data-[state=active]:text-white sm:flex-none sm:px-6"

/** The 28 states, plus any union territory that has an open job. */
function stateOptions(state: OpenJobsState) {
  const names = new Map(INDIAN_STATES_28.map((name) => [toSlug(name), name as string]))
  if (state.status === "ready") for (const { state: place } of state.jobs) if (place) names.set(place.slug, place.name)
  return [...names].sort(([, a], [, b]) => a.localeCompare(b))
}

export default function EligibilityCheckerClient() {
  const today = useToday()
  const birth = useBirth(today)
  const { details } = useToolDetails()
  const { state, retry } = useOpenJobs()
  const states = useMemo(() => stateOptions(state), [state])
  const person: Person | null = birth && details.study ? { ...details, birth, study: details.study } : null

  return (
    <ToolColumns
      inputsLabel="Your details"
      inputs={
        <>
          <BirthField today={today} />
          <Field label="Highest qualification passed">
            {(props) => (
              <SelectInput {...props} value={details.study} onChange={(event) => updateDetails({ study: event.target.value as StudyLevel | "" })}>
                <option value="">Choose one</option>
                {STUDY_LEVELS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          <GroupFields />
          <Field label="Home state (optional)" hint="State jobs often prefer or require residents.">
            {(props) => (
              <SelectInput {...props} value={details.state} onChange={(event) => updateDetails({ state: event.target.value })}>
                <option value="">Not chosen</option>
                {states.map(([slug, name]) => (
                  <option key={slug} value={slug}>
                    {name}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          <DetailsPrivacy />
        </>
      }
    >
      {person ? (
        <Tabs defaultValue="jobs">
          <TabsList className="cj-card tool-tabs flex h-auto w-full justify-start gap-1 rounded-full p-1.5 sm:inline-flex sm:w-auto">
            <TabsTrigger value="jobs" className={TAB}>
              <Briefcase className="hidden h-4 w-4 sm:block" aria-hidden />
              Open jobs now
            </TabsTrigger>
            <TabsTrigger value="exams" className={TAB}>
              <GraduationCap className="hidden h-4 w-4 sm:block" aria-hidden />
              Major exams
            </TabsTrigger>
          </TabsList>
          <TabsContent value="jobs" className="mt-5">
            <JobMatches state={state} onRetry={retry} person={person} today={today} />
          </TabsContent>
          <TabsContent value="exams" className="mt-5">
            <ExamMatches person={person} today={today} />
          </TabsContent>
        </Tabs>
      ) : (
        <EmptyResult title="Add your birth date and qualification">We compare them with every open job on ChayanJobs and with major exam notices, and show the reason for each answer.</EmptyResult>
      )}
    </ToolColumns>
  )
}
