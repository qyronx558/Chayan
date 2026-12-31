import { publicApiResponse } from "@/lib/cache"
import { toErrorResponse } from "@/lib/errors"
import { getJobMapData } from "@/lib/job-map/map-data"

/** GET → open jobs per city, state and district, for the globe on the home page. */
export async function GET() {
  try {
    return publicApiResponse({ success: true, data: await getJobMapData() }, "gov")
  } catch (error) {
    return toErrorResponse(error, "The job map is not available right now")
  }
}
