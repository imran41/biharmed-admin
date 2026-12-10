import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission, requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/security";

const bulkSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  action: z.enum(["SOFT_DELETE", "APPROVE", "REJECT", "SUSPEND", "INACTIVE", "RESTORE"]),
  notes: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const parsed = bulkSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid bulk request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { ids, action, notes } = parsed.data;
  const actorId = authCheck.session.user.id;
  const actorName =
    authCheck.session.user.name || authCheck.session.user.email || "Admin";

  if (action === "RESTORE") {
    const superCheck = await requireAdminPermission("ALL");
    if (superCheck.error) {
      return NextResponse.json(
        { error: "Only Super Admins can restore deleted listings." },
        { status: superCheck.status }
      );
    }
  }

  const targets = await prisma.business.findMany({
    where: { id: { in: ids } },
    select: { id: true, status: true, name: true },
  });

  if (targets.length === 0) {
    return NextResponse.json({ error: "No matching listings found" }, { status: 404 });
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    for (const biz of targets) {
      if (action === "SOFT_DELETE") {
        await tx.business.update({
          where: { id: biz.id },
          data: {
            deletedAt: now,
            deletedById: actorId,
            deletedByName: actorName,
          },
        });
        await tx.businessActivity.create({
          data: {
            businessId: biz.id,
            actionType: "LISTING_DELETED",
            previousStatus: biz.status,
            newStatus: biz.status,
            description: `Bulk soft-deleted by ${actorName}.${notes ? ` Note: ${notes}` : ""}`,
            actorId,
            actorName,
          },
        });
      } else if (action === "RESTORE") {
        await tx.business.update({
          where: { id: biz.id },
          data: {
            deletedAt: null,
            deletedById: null,
            deletedByName: null,
          },
        });
        await tx.businessActivity.create({
          data: {
            businessId: biz.id,
            actionType: "LISTING_RESTORED",
            previousStatus: biz.status,
            newStatus: biz.status,
            description: `Bulk restored by ${actorName}.`,
            actorId,
            actorName,
          },
        });
      } else {
        const statusMap = {
          APPROVE: "APPROVED",
          REJECT: "REJECTED",
          SUSPEND: "SUSPENDED",
          INACTIVE: "INACTIVE",
        } as const;
        const nextStatus = statusMap[action];
        const isApproving = nextStatus === "APPROVED" && biz.status !== "APPROVED";

        await tx.business.update({
          where: { id: biz.id },
          data: {
            status: nextStatus,
            ...(isApproving
              ? {
                  approvedAt: now,
                  approvedById: actorId,
                  approvedByName: actorName,
                }
              : {}),
          },
        });

        await tx.businessActivity.create({
          data: {
            businessId: biz.id,
            actionType:
              nextStatus === "APPROVED"
                ? "LISTING_APPROVED"
                : nextStatus === "REJECTED"
                  ? "LISTING_REJECTED"
                  : nextStatus === "SUSPENDED"
                    ? "LISTING_SUSPENDED"
                    : "LISTING_INACTIVE",
            previousStatus: biz.status,
            newStatus: nextStatus,
            description: `Bulk status update (${biz.status} → ${nextStatus}) by ${actorName}.${
              notes ? ` Note: ${notes}` : ""
            }`,
            actorId,
            actorName,
          },
        });
      }
    }
  });

  await logAudit({
    actorId,
    action: `ADMIN_BULK_${action}_BUSINESSES`,
    entityType: "BUSINESS",
    entityId: ids.slice(0, 5).join(","),
    details: { count: targets.length, action, ids },
  });

  return NextResponse.json({ updatedCount: targets.length, action });
}
