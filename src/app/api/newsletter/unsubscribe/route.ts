import { NextRequest, NextResponse } from "next/server"
import { readUnsubscribeParams } from "@/lib/email-layout"
import { toErrorResponse } from "@/lib/errors"
import { prisma } from "@/lib/prisma"

/**
 * Stops the alert emails for the address a signed link was made for.
 * Mail apps call this directly for their own unsubscribe button (RFC 8058),
 * and the /unsubscribe page calls it when the person confirms.
 * Only POST changes anything: link scanners open every GET.
 */
export async function POST(request: NextRequest) {
  try {
    const email = readUnsubscribeParams(request.nextUrl.searchParams)
    if (!email) return NextResponse.json({ success: false, error: "This unsubscribe link is not valid." }, { status: 400 })
    await prisma.newsletter.deleteMany({ where: { email: { equals: email, mode: "insensitive" } } })
    return NextResponse.json({ success: true, data: { email } })
  } catch (error) {
    return toErrorResponse(error, "Could not unsubscribe. Please try again.")
  }
}
