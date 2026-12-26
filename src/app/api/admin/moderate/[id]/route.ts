import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/security";
import { ReviewStatus, VerificationStatus } from "@prisma/client";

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

  if (body.type === "REVIEW") {
    const updated = await prisma.$transaction(async (tx) => {
      const rev = await tx.review.update({
        where: { id },
        data: { status: body.status as ReviewStatus },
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
      action: "ADMIN_MODERATE_REVIEW",
      entityType: "REVIEW",
      entityId: id,
      details: { status: body.status },
    });
    return NextResponse.json({ review: updated });
  }

  if (body.type === "VERIFICATION") {
    const status = body.status as VerificationStatus;
    const vr = await prisma.$transaction(async (tx) => {
      const updatedVr = await tx.verificationRequest.update({
        where: { id },
        data: {
          status,
          reviewedById: authCheck.session!.user.id,
          reviewNotes: body.reviewNotes || null,
        },
      });
      if (status === "VERIFIED") {
        await tx.business.update({
          where: { id: updatedVr.businessId },
          data: { isVerified: true, status: "APPROVED" },
        });
      }
      return updatedVr;
    });

    await logAudit({
      actorId: authCheck.session.user.id,
      action: "ADMIN_REVIEW_VERIFICATION",
      entityType: "VERIFICATION_REQUEST",
      entityId: id,
      details: { status },
    });
    return NextResponse.json({ verificationRequest: vr });
  }

  return NextResponse.json({ error: "Invalid moderation type" }, { status: 400 });
}
