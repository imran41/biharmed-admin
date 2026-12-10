import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission } from "@/lib/auth";
import { logAudit } from "@/lib/security";
import type { AppointmentStatus, EnquiryStatus } from "@prisma/client";

const bulkSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
  mode: z.enum(["ENQUIRY", "APPOINTMENT"]),
  status: z.string().optional(),
  appointmentStatus: z.string().optional(),
});

export async function POST(req: Request) {
  const authCheck = await requireAdminPermission("MANAGE_ENQUIRIES");
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const body = await req.json();
  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid bulk request" }, { status: 400 });
  }

  const { ids, mode, status, appointmentStatus } = parsed.data;
  const actorId = authCheck.session.user.id;
  const actorName = authCheck.session.user.name || authCheck.session.user.email;

  await prisma.$transaction(async (tx) => {
    if (mode === "APPOINTMENT" && appointmentStatus) {
      await tx.enquiry.updateMany({
        where: { id: { in: ids }, enquiryType: "APPOINTMENT" },
        data: {
          appointmentStatus: appointmentStatus as AppointmentStatus,
          statusChangedAt: new Date(),
        },
      });
      await tx.recordActivity.createMany({
        data: ids.map((id) => ({
          enquiryId: id,
          activityType: "BULK_APPOINTMENT_STATUS_UPDATED",
          description: `Bulk appointment status updated to ${appointmentStatus}`,
          performedById: actorId,
          performedByName: actorName,
        })),
      });
    } else if (mode === "ENQUIRY" && status) {
      await tx.enquiry.updateMany({
        where: { id: { in: ids }, enquiryType: { not: "APPOINTMENT" } },
        data: {
          status: status as EnquiryStatus,
          statusChangedAt: new Date(),
        },
      });
      await tx.recordActivity.createMany({
        data: ids.map((id) => ({
          enquiryId: id,
          activityType: "BULK_ENQUIRY_STATUS_UPDATED",
          description: `Bulk enquiry status updated to ${status}`,
          performedById: actorId,
          performedByName: actorName,
        })),
      });
    }
  });

  await logAudit({
    actorId,
    action: "ADMIN_BULK_UPDATE_ENQUIRIES",
    entityType: mode,
    entityId: "bulk",
    details: { count: ids.length, status, appointmentStatus },
  });

  return NextResponse.json({ updatedCount: ids.length });
}
