import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { CACHE_TAGS, publicApiResponse, revalidateTags } from "@/lib/cache"
import { departmentSchema } from "@/lib/validations"
import { isAdmin } from "@/lib/roles"
import { toErrorResponse } from "@/lib/errors"

export async function GET() {
  try {
    const departments = await prisma.department.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { job: true, result: true, admitCard: true, answerKey: true, admission: true, syllabus: true },
        },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    })
    return publicApiResponse({ success: true, data: departments }, "gov")
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch departments")
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    }
    if (!isAdmin(session.user.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 })
    }

    const body = await request.json()
    const validation = departmentSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: validation.error.issues[0].message },
        { status: 400 }
      )
    }

    const department = await prisma.department.create({
      data: {
        ...validation.data,
        createdBy: { connect: { id: session.user.id } },
      },
    })

    revalidateTags([CACHE_TAGS.taxonomy])
    return NextResponse.json({ success: true, data: department }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && (error as Error & { code?: string }).code === "P2002") {
      return NextResponse.json(
        { success: false, error: "A department with this name or slug already exists" },
        { status: 409 }
      )
    }
    return toErrorResponse(error, "Failed to create department")
  }
}
