import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { notificationSchema } from "@/lib/validations"
import { Prisma } from "@prisma/client"
import { isAdmin } from "@/lib/roles"
import { toErrorResponse } from "@/lib/errors"
import { scheduleSearchIndexRefresh } from "@/lib/search-index-refresh"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const notification = await prisma.notification.findUnique({
      where: { id },
      include: { category: true },
    })

    if (!notification) {
      return NextResponse.json({ success: false, error: "Notification not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true, data: notification })
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch notification")
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    }
    if (!isAdmin(session.user.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 })
    }

    const { id } = await params
    const existing = await prisma.notification.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ success: false, error: "Notification not found" }, { status: 404 })
    }

    const body = await request.json()
    const validation = notificationSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: validation.error.issues[0].message },
        { status: 400 }
      )
    }

    const { title, slug, content, categoryId, type, officialUrl, isTrending } = validation.data

    const data: Prisma.NotificationUpdateInput = {
      title,
      slug,
      ...(content !== undefined ? { content } : {}),
      category: { connect: { id: categoryId } },
      ...(type !== undefined ? { type } : {}),
      ...(officialUrl !== undefined && officialUrl !== null ? { officialUrl } : {}),
      isTrending: isTrending || false,
    }

    const notification = await prisma.notification.update({ where: { id }, data })
    scheduleSearchIndexRefresh()

    return NextResponse.json({ success: true, data: notification })
  } catch (error) {
    return toErrorResponse(error, "Failed to update notification")
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    }
    if (!isAdmin(session.user.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 })
    }

    const { id } = await params
    const existing = await prisma.notification.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ success: false, error: "Notification not found" }, { status: 404 })
    }

    await prisma.notification.delete({ where: { id } })
    scheduleSearchIndexRefresh()

    return NextResponse.json({ success: true, data: null })
  } catch (error) {
    return toErrorResponse(error, "Failed to delete notification")
  }
}
