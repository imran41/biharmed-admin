import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminPermission } from "@/lib/auth";
import { logAudit } from "@/lib/security";
import {
  APPOINTMENT_STATUS_LABELS,
  buildEnquiryWhere,
  buildSafeCsv,
  ENQUIRY_STATUS_LABELS,
  formatDateIST,
  formatTimeIST,
  formatTimestampIST,
} from "@/lib/admin-enquiries";

export async function GET(req: Request) {
  const authCheck = await requireAdminPermission("EXPORT_CSV");
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") === "APPOINTMENT" ? "APPOINTMENT" : "ENQUIRY";
  const where = buildEnquiryWhere(searchParams, mode);

  const records = await prisma.enquiry.findMany({
    where,
    include: {
      business: {
        select: {
          name: true,
          category: { select: { name: true } },
          doctors: { select: { name: true }, take: 1 },
        },
      },
      doctor: { select: { name: true } },
    },
    orderBy: mode === "APPOINTMENT" ? { preferredDate: "desc" } : { createdAt: "desc" },
    take: 10000,
  });

  await logAudit({
    actorId: authCheck.session.user.id,
    action: "ADMIN_CSV_EXPORT",
    entityType: mode,
    entityId: "bulk_export",
    details: { count: records.length, filters: Object.fromEntries(searchParams.entries()) },
  });

  if (mode === "APPOINTMENT") {
    const headers = [
      "Appointment ID",
      "Patient Name",
      "Patient Phone",
      "Doctor Name",
      "Clinic Name",
      "Category",
      "Appointment Date",
      "Appointment Time",
      "Booking Created At",
      "Status",
    ];
    const rows = records.map((r) => {
      const doctorName =
        r.doctor?.name || r.business.doctors[0]?.name || r.business.name;
      const apptStatus = r.appointmentStatus || "PENDING_CONFIRMATION";
      return [
        r.id,
        r.customerName,
        r.customerPhone,
        doctorName,
        r.business.name,
        r.business.category.name,
        formatDateIST(r.preferredDate),
        formatTimeIST(r.preferredDate),
        formatTimestampIST(r.createdAt),
        APPOINTMENT_STATUS_LABELS[apptStatus] || apptStatus,
      ];
    });

    const csv = buildSafeCsv(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="biharmed-appointments-${Date.now()}.csv"`,
      },
    });
  }

  const headers = [
    "Enquiry ID",
    "Patient Name",
    "Patient Phone",
    "Doctor Name",
    "Clinic Name",
    "Category",
    "Message",
    "Created At",
    "Status",
  ];
  const rows = records.map((r) => {
    const doctorName =
      r.doctor?.name || r.business.doctors[0]?.name || r.business.name;
    return [
      r.id,
      r.customerName,
      r.customerPhone,
      doctorName,
      r.business.name,
      r.business.category.name,
      r.message,
      formatTimestampIST(r.createdAt),
      ENQUIRY_STATUS_LABELS[r.status] || r.status,
    ];
  });

  const csv = buildSafeCsv(headers, rows);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="biharmed-enquiries-${Date.now()}.csv"`,
    },
  });
}
