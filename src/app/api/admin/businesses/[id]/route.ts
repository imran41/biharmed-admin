import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission, requireRole } from "@/lib/auth";
import { logAudit, sanitizeText } from "@/lib/security";
import { ListingStatus } from "@prisma/client";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const business = await prisma.business.findUnique({
    where: { id },
    include: {
      category: true,
      location: true,
      owner: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
      },
      doctors: true,
      services: true,
      hours: { orderBy: { dayOfWeek: "asc" } },
      branches: { include: { location: true } },
      verificationRequests: { orderBy: { createdAt: "desc" } },
      activities: { orderBy: { createdAt: "desc" } },
      _count: {
        select: { enquiries: true, reviews: true },
      },
    },
  });

  if (!business) {
    return NextResponse.json({ error: "Business listing not found" }, { status: 404 });
  }

  return NextResponse.json({ business });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const body = await req.json();
  const actorId = authCheck.session.user.id;
  const actorName =
    authCheck.session.user.name || authCheck.session.user.email || "Admin";

  const existing = await prisma.business.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Business listing not found" }, { status: 404 });
  }

  // Handle Restore (Super Admin only)
  if (body.action === "RESTORE") {
    const superCheck = await requireAdminPermission("ALL");
    if (superCheck.error) {
      return NextResponse.json(
        { error: "Only Super Admins can restore deleted listings." },
        { status: superCheck.status }
      );
    }

    const restored = await prisma.business.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
        deletedByName: null,
      },
    });

    await prisma.businessActivity.create({
      data: {
        businessId: id,
        actionType: "LISTING_RESTORED",
        previousStatus: existing.status,
        newStatus: restored.status,
        description: `Listing restored from Deleted Listings by ${actorName}.`,
        actorId,
        actorName,
      },
    });

    await logAudit({
      actorId,
      action: "ADMIN_RESTORE_BUSINESS",
      entityType: "BUSINESS",
      entityId: id,
      details: { name: existing.name },
    });

    return NextResponse.json({ business: restored });
  }

  // Handle Soft Delete via PATCH
  if (body.action === "SOFT_DELETE") {
    const now = new Date();
    const deleted = await prisma.business.update({
      where: { id },
      data: {
        deletedAt: now,
        deletedById: actorId,
        deletedByName: actorName,
      },
    });

    await prisma.businessActivity.create({
      data: {
        businessId: id,
        actionType: "LISTING_DELETED",
        previousStatus: existing.status,
        newStatus: existing.status,
        description: `Listing soft-deleted by ${actorName}.`,
        actorId,
        actorName,
        metadata: body.notes ? { notes: sanitizeText(String(body.notes)) } : undefined,
      },
    });

    await logAudit({
      actorId,
      action: "ADMIN_SOFT_DELETE_BUSINESS",
      entityType: "BUSINESS",
      entityId: id,
      details: { name: existing.name },
    });

    return NextResponse.json({ business: deleted });
  }

  let assignedOwnerId: string | undefined;
  if (body.assignDoctorEmail) {
    const email = String(body.assignDoctorEmail).toLowerCase().trim();
    let targetUser = await prisma.user.findUnique({
      where: { email },
      include: { businessOwner: true },
    });
    if (!targetUser) {
      const passwordHash = await bcrypt.hash(
        crypto.randomBytes(16).toString("hex"),
        10
      );
      targetUser = await prisma.user.create({
        data: {
          name: sanitizeText(existing.name || email.split("@")[0]),
          email,
          passwordHash,
          role: "BUSINESS_OWNER",
          emailVerified: new Date(),
          consentAcceptedAt: new Date(),
          businessOwner: { create: {} },
        },
        include: { businessOwner: true },
      });
    } else if (!targetUser.businessOwner) {
      targetUser.businessOwner = await prisma.businessOwner.create({
        data: { userId: targetUser.id },
      });
    }
    assignedOwnerId = targetUser.businessOwner!.id;
  }

  const nextStatus = body.status ? (body.status as ListingStatus) : undefined;
  const isApproving = nextStatus === "APPROVED" && existing.status !== "APPROVED";
  const now = new Date();

  const updated = await prisma.business.update({
    where: { id },
    data: {
      ...(assignedOwnerId ? { ownerId: assignedOwnerId } : {}),
      ...(nextStatus ? { status: nextStatus } : {}),
      ...(isApproving
        ? {
            approvedAt: now,
            approvedById: actorId,
            approvedByName: actorName,
          }
        : {}),
      ...(body.isVerified !== undefined ? { isVerified: Boolean(body.isVerified) } : {}),
      ...(body.isFeatured !== undefined ? { isFeatured: Boolean(body.isFeatured) } : {}),
      ...(body.isSponsored !== undefined ? { isSponsored: Boolean(body.isSponsored) } : {}),
    },
  });

  // Append immutable activity timeline record
  const activityEntries: {
    businessId: string;
    actionType: string;
    previousStatus?: string;
    newStatus?: string;
    description: string;
    actorId: string;
    actorName: string;
    metadata?: Record<string, unknown>;
  }[] = [];

  if (nextStatus && nextStatus !== existing.status) {
    const actionTypeMap: Record<ListingStatus, string> = {
      APPROVED: "LISTING_APPROVED",
      REJECTED: "LISTING_REJECTED",
      SUSPENDED: "LISTING_SUSPENDED",
      INACTIVE: "LISTING_INACTIVE",
      PENDING: "LISTING_REVIEWED",
      NEEDS_REVIEW: "CONTENT_FLAGGED",
    };
    activityEntries.push({
      businessId: id,
      actionType: actionTypeMap[nextStatus] || "LISTING_UPDATED",
      previousStatus: existing.status,
      newStatus: nextStatus,
      description: `Status changed from ${existing.status} to ${nextStatus} by ${actorName}.${
        body.notes ? ` Note: ${sanitizeText(String(body.notes))}` : ""
      }`,
      actorId,
      actorName,
    });
  } else if (
    body.isVerified !== undefined ||
    body.isFeatured !== undefined ||
    body.isSponsored !== undefined ||
    assignedOwnerId
  ) {
    activityEntries.push({
      businessId: id,
      actionType: assignedOwnerId ? "OWNER_ASSIGNED" : "LISTING_UPDATED",
      previousStatus: existing.status,
      newStatus: updated.status,
      description: assignedOwnerId
        ? `Assigned doctor/owner email (${body.assignDoctorEmail}) by ${actorName}.`
        : `Listing attributes updated by ${actorName}.`,
      actorId,
      actorName,
    });
  }

  if (activityEntries.length > 0) {
    await prisma.businessActivity.createMany({
      data: activityEntries.map((e) => ({
        businessId: e.businessId,
        actionType: e.actionType,
        previousStatus: e.previousStatus,
        newStatus: e.newStatus,
        description: e.description,
        actorId: e.actorId,
        actorName: e.actorName,
      })),
    });
  }

  await logAudit({
    actorId,
    action: "ADMIN_UPDATE_BUSINESS",
    entityType: "BUSINESS",
    entityId: id,
    details: body,
  });

  return NextResponse.json({ business: updated });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const permanent = searchParams.get("permanent") === "true";
  const actorId = authCheck.session.user.id;
  const actorName =
    authCheck.session.user.name || authCheck.session.user.email || "Admin";

  const existing = await prisma.business.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Business listing not found" }, { status: 404 });
  }

  if (permanent) {
    const superCheck = await requireAdminPermission("ALL");
    if (superCheck.error) {
      return NextResponse.json(
        { error: "Only Super Admins can permanently delete listings." },
        { status: superCheck.status }
      );
    }

    await prisma.business.delete({ where: { id } });
    await logAudit({
      actorId,
      action: "ADMIN_PERMANENT_DELETE_BUSINESS",
      entityType: "BUSINESS",
      entityId: id,
      details: { name: existing.name },
    });
    return NextResponse.json({ deleted: true, permanent: true });
  }

  const now = new Date();
  const softDeleted = await prisma.business.update({
    where: { id },
    data: {
      deletedAt: now,
      deletedById: actorId,
      deletedByName: actorName,
    },
  });

  await prisma.businessActivity.create({
    data: {
      businessId: id,
      actionType: "LISTING_DELETED",
      previousStatus: existing.status,
      newStatus: existing.status,
      description: `Listing soft-deleted by ${actorName}.`,
      actorId,
      actorName,
    },
  });

  await logAudit({
    actorId,
    action: "ADMIN_SOFT_DELETE_BUSINESS",
    entityType: "BUSINESS",
    entityId: id,
    details: { name: existing.name },
  });

  return NextResponse.json({ business: softDeleted, deleted: true, permanent: false });
}
