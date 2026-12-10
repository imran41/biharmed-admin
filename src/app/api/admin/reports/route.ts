import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { buildSafeCsv, formatDateIST, resolveDateRange } from "@/lib/admin-enquiries";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { searchParams } = new URL(req.url);
  const datePreset = searchParams.get("datePreset");
  const fromDate = searchParams.get("fromDate");
  const toDate = searchParams.get("toDate");
  const categoryId = searchParams.get("categoryId")?.trim();
  const doctorName = searchParams.get("doctorName")?.trim();
  const clinicName = searchParams.get("clinicName")?.trim();

  const where: Prisma.EnquiryWhereInput = {};
  const and: Prisma.EnquiryWhereInput[] = [];

  const range = resolveDateRange(datePreset, fromDate, toDate);
  if (range.gte || range.lte) and.push({ createdAt: range });
  if (categoryId) and.push({ business: { categoryId } });
  if (clinicName) and.push({ business: { name: { contains: clinicName, mode: "insensitive" } } });
  if (doctorName) {
    and.push({
      OR: [
        { doctor: { name: { contains: doctorName, mode: "insensitive" } } },
        { business: { doctors: { some: { name: { contains: doctorName, mode: "insensitive" } } } } },
        { business: { name: { contains: doctorName, mode: "insensitive" }, businessType: "DOCTOR" } },
      ],
    });
  }
  if (and.length > 0) where.AND = and;

  const records = await prisma.enquiry.findMany({
    where,
    include: {
      business: {
        select: {
          id: true,
          name: true,
          businessType: true,
          category: { select: { name: true } },
          location: { select: { city: true, locality: true } },
          doctors: { select: { name: true }, take: 1 },
        },
      },
      doctor: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const enquiries = records.filter((r) => r.enquiryType !== "APPOINTMENT");
  const appointments = records.filter((r) => r.enquiryType === "APPOINTMENT");

  // Strict conversion calculation: enquiries marked CONVERTED or linked via convertedFromEnquiryId
  const convertedEnquiryIds = new Set(
    appointments.map((a) => a.convertedFromEnquiryId).filter(Boolean) as string[]
  );
  const convertedCount = enquiries.filter(
    (e) => e.status === "CONVERTED" || convertedEnquiryIds.has(e.id)
  ).length;
  const conversionRate =
    enquiries.length > 0
      ? Math.round((convertedCount / enquiries.length) * 1000) / 10
      : 0;

  const cancelledCount = appointments.filter(
    (a) =>
      a.appointmentStatus === "CANCELLED_BY_PATIENT" ||
      a.appointmentStatus === "CANCELLED_BY_DOCTOR"
  ).length;
  const cancellationRate =
    appointments.length > 0
      ? Math.round((cancelledCount / appointments.length) * 1000) / 10
      : 0;

  const bucketCount = (
    list: typeof records,
    keyFn: (r: (typeof records)[number]) => string
  ) => {
    const map = new Map<string, number>();
    for (const r of list) {
      const k = keyFn(r);
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  };

  const dailyEnquiries = bucketCount(enquiries, (r) => formatDateIST(r.createdAt)).slice(0, 14);
  const dailyAppointments = bucketCount(appointments, (r) =>
    formatDateIST(r.preferredDate || r.createdAt)
  ).slice(0, 14);

  const enquiriesByCategory = bucketCount(enquiries, (r) => r.business.category.name);
  const appointmentsByCategory = bucketCount(appointments, (r) => r.business.category.name);
  const topDoctors = bucketCount(
    records,
    (r) => r.doctor?.name || r.business.doctors[0]?.name || r.business.name
  ).slice(0, 10);
  const topClinics = bucketCount(records, (r) => r.business.name).slice(0, 10);
  const activeLocations = bucketCount(
    records,
    (r) => `${r.business.location.locality}, ${r.business.location.city}`
  ).slice(0, 10);

  if (searchParams.get("format") === "csv") {
    const headers = ["Metric / Group", "Label", "Count"];
    const rows: unknown[][] = [
      ["Summary", "Total Enquiries", enquiries.length],
      ["Summary", "Total Appointments", appointments.length],
      ["Summary", "Enquiry-to-Appointment Conversion Rate (%)", conversionRate],
      ["Summary", "Appointment Cancellation Rate (%)", cancellationRate],
      ...enquiriesByCategory.map((c) => ["Enquiries by Category", c.label, c.count]),
      ...appointmentsByCategory.map((c) => ["Appointments by Category", c.label, c.count]),
      ...topDoctors.map((d) => ["Top Doctors", d.label, d.count]),
      ...topClinics.map((c) => ["Top Clinics", c.label, c.count]),
      ...activeLocations.map((l) => ["Active Locations", l.label, l.count]),
    ];
    const csv = buildSafeCsv(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="biharmed-analytics-report-${Date.now()}.csv"`,
      },
    });
  }

  return NextResponse.json({
    summary: {
      totalEnquiries: enquiries.length,
      totalAppointments: appointments.length,
      convertedCount,
      conversionRate,
      cancelledCount,
      cancellationRate,
    },
    dailyEnquiries,
    dailyAppointments,
    enquiriesByCategory,
    appointmentsByCategory,
    topDoctors,
    topClinics,
    activeLocations,
  });
}
