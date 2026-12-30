import { NextResponse } from "next/server"
import { publicApiResponse } from "@/lib/cache"
import { todayInIndia } from "@/lib/tools/age"
import { listOpenJobs } from "@/lib/tools/open-jobs"

/**
 * The same list for every visitor. It takes no input on purpose: birth date and
 * category stay in the browser, which does the matching.
 */
export async function GET() {
  try {
    const jobs = await listOpenJobs(new Date(`${todayInIndia()}T00:00:00Z`))
    return publicApiResponse({ success: true, data: jobs }, "gov")
  } catch (error) {
    console.error("[tools] Failed to list open jobs:", error)
    return NextResponse.json({ success: false, error: "We couldn't load the open jobs. Please try again shortly." }, { status: 500 })
  }
}
