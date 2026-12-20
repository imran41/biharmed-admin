import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logAudit, sanitizeText } from "@/lib/security";
import { normalizeBlocklist } from "@/lib/content-moderation";
import { ComplaintStatus, Prisma, ReviewStatus } from "@prisma/client";

export async function GET() {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const [needsReviewListings, complaints, pendingReviews, config] = await Promise.all([
    prisma.business.findMany({
      where: { status: "NEEDS_REVIEW", deletedAt: null },
      include: {
        category: { select: { name: true } },
        location: { select: { city: true, locality: true } },
        owner: { include: { user: { select: { name: true, email: true } } } },
        activities: { orderBy: { createdAt: "desc" }, take: 5 },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.complaint.findMany({
      include: {
        business: { select: { id: true, name: true, slug: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.review.findMany({
      where: { status: { in: ["PENDING", "FLAGGED"] } },
      include: {
        business: { select: { id: true, name: true, slug: true } },
        user: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.platformConfig.findUnique({
      where: { id: "global" },
      select: { contentBlocklist: true },
    }),
  ]);

  return NextResponse.json({
    needsReviewListings,
    complaints,
    pendingReviews,
    blocklist: normalizeBlocklist(config?.contentBlocklist),
  });
}

export async function PATCH(request: NextRequest) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const body = await request.json();
    const action = String(body.action || "");
    const actorName = authCheck.session.user.name || authCheck.session.user.email || "Admin";

    if (action === "update_blocklist") {
      const normalized = normalizeBlocklist(body.blocklist);
      await prisma.platformConfig.upsert({
        where: { id: "global" },
        update: { contentBlocklist: normalized as unknown as Prisma.InputJsonValue },
        create: {
          id: "global",
          contentBlocklist: normalized as unknown as Prisma.InputJsonValue,
        },
      });

      await logAudit({
        actorId: authCheck.session.user.id,
        action: "UPDATE_CONTENT_BLOCKLIST",
        entityType: "PlatformConfig",
        entityId: "global",
        details: { count: normalized.length },
      });

      return NextResponse.json({ ok: true, blocklist: normalized });
    }

    if (action === "moderate_listing") {
      const businessId = String(body.businessId || "");
      const decision = String(body.decision || "");
      const reason = body.reason ? sanitizeText(String(body.reason)) : null;

      const existing = await prisma.business.findUnique({ where: { id: businessId } });
      if (!existing) {
        return NextResponse.json({ error: "Listing not found" }, { status: 404 });
      }

      if (decision === "APPROVE" || decision === "EDIT_AND_APPROVE") {
        const updated = await prisma.business.update({
          where: { id: businessId },
          data: {
            status: "APPROVED",
            flaggedPhrases: Prisma.DbNull,
            moderationReason: reason || null,
            approvedAt: new Date(),
            approvedById: authCheck.session.user.id,
            approvedByName: actorName,
            ...(body.editedName ? { name: sanitizeText(String(body.editedName)) } : {}),
            ...(body.editedDescription
              ? { description: sanitizeText(String(body.editedDescription)) }
              : {}),
            activities: {
              create: {
                actionType:
                  decision === "EDIT_AND_APPROVE" ? "CONTENT_EDITED_AND_APPROVED" : "CONTENT_APPROVED",
                previousStatus: existing.status,
                newStatus: "APPROVED",
                description:
                  reason ||
                  (decision === "EDIT_AND_APPROVE"
                    ? "Admin edited listing copy and approved."
                    : "Admin reviewed flagged listing and approved."),
                actorId: authCheck.session.user.id,
                actorName,
              },
            },
          },
        });

        await logAudit({
          actorId: authCheck.session.user.id,
          action: "ADMIN_MODERATION_APPROVE_LISTING",
          entityType: "BUSINESS",
          entityId: businessId,
          details: { decision },
        });

        return NextResponse.json({ ok: true, business: updated });
      }

      if (decision === "REJECT") {
        if (!reason) {
          return NextResponse.json({ error: "Rejection reason is required" }, { status: 400 });
        }
        const updated = await prisma.business.update({
          where: { id: businessId },
          data: {
            status: "REJECTED",
            moderationReason: reason,
            activities: {
              create: {
                actionType: "CONTENT_REJECTED",
                previousStatus: existing.status,
                newStatus: "REJECTED",
                description: `Rejected by admin: ${reason}`,
                actorId: authCheck.session.user.id,
                actorName,
              },
            },
          },
        });

        await logAudit({
          actorId: authCheck.session.user.id,
          action: "ADMIN_MODERATION_REJECT_LISTING",
          entityType: "BUSINESS",
          entityId: businessId,
          details: { reason },
        });

        return NextResponse.json({ ok: true, business: updated });
      }

      return NextResponse.json({ error: "Invalid moderation decision" }, { status: 400 });
    }

    if (action === "update_complaint") {
      const complaintId = String(body.complaintId || "");
      const status = String(body.status || "") as ComplaintStatus;
      const resolutionNotes = body.resolutionNotes ? sanitizeText(String(body.resolutionNotes)) : null;
      const suspendListing = Boolean(body.suspendListing);

      if (!["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"].includes(status)) {
        return NextResponse.json({ error: "Invalid complaint status" }, { status: 400 });
      }

      const updated = await prisma.complaint.update({
        where: { id: complaintId },
        data: {
          status,
          ...(resolutionNotes !== null ? { resolutionNotes } : {}),
        },
      });

      if (suspendListing && updated.businessId) {
        await prisma.business.update({
          where: { id: updated.businessId },
          data: {
            status: "SUSPENDED",
            moderationReason: resolutionNotes || "Suspended following user listing report.",
            activities: {
              create: {
                actionType: "LISTING_SUSPENDED_FROM_REPORT",
                newStatus: "SUSPENDED",
                description: resolutionNotes || `Suspended from report ${complaintId}`,
                actorId: authCheck.session.user.id,
                actorName,
              },
            },
          },
        });
      }

      await logAudit({
        actorId: authCheck.session.user.id,
        action: "ADMIN_UPDATE_COMPLAINT",
        entityType: "COMPLAINT",
        entityId: complaintId,
        details: { status, suspendListing },
      });

      return NextResponse.json({ ok: true, complaint: updated });
    }

    if (action === "moderate_review") {
      const reviewId = String(body.reviewId || "");
      const status = String(body.status || "") as ReviewStatus;
      if (!["PUBLISHED", "REMOVED"].includes(status)) {
        return NextResponse.json({ error: "Invalid review status" }, { status: 400 });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const rev = await tx.review.update({
          where: { id: reviewId },
          data: { status },
        });
        const stats = await tx.review.aggregate({
          where: { businessId: rev.businessId, status: "PUBLISHED" },
          _avg: { rating: true },
          _count: { rating: true },
        });
        await tx.business.update({
          where: { id: rev.businessId },
          data: {
            averageRating: Math.round((stats._avg.rating || 0) * 10) / 10,
            totalReviews: stats._count.rating,
          },
        });
        return rev;
      });

      await logAudit({
        actorId: authCheck.session.user.id,
        action: "ADMIN_MODERATE_EXPERIENCE_REVIEW",
        entityType: "REVIEW",
        entityId: reviewId,
        details: { status },
      });

      return NextResponse.json({ ok: true, review: updated });
    }

    return NextResponse.json({ error: "Unsupported moderation action" }, { status: 400 });
  } catch (err) {
    console.error("Admin moderation PATCH error:", err);
    return NextResponse.json({ error: "Failed to process moderation action" }, { status: 500 });
  }
}
