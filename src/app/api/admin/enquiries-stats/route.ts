import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { resolveDateRange } from "@/lib/admin-enquiries";

export async function GET() {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const todayRange = resolveDateRange("TODAY");
  const weekRange = resolveDateRange("LAST_7_DAYS");
  const monthRange = resolveDateRange("THIS_MONTH");
  const now = new Date();

  const enquiryFilter = {
    enquiryType: { in: ["ENQUIRY", "CALLBACK", "WHATSAPP_INTENT"] as ("ENQUIRY" | "CALLBACK" | "WHATSAPP_INTENT")[] },
  };
  const apptFilter = { enquiryType: "APPOINTMENT" as const };

  const [
    totalEnquiries,
    todayEnquiries,
    weekEnquiries,
    monthEnquiries,
    pendingEnquiries,
    contactedEnquiries,
    convertedEnquiries,
    closedEnquiries,
    totalAppointments,
    todayAppointments,
    upcomingAppointments,
    completedAppointments,
    pendingConfirmAppointments,
    cancelledAppointments,
    rejectedAppointments,
    categories,
    admins,
  ] = await Promise.all([
    prisma.enquiry.count({ where: enquiryFilter }),
    prisma.enquiry.count({ where: { ...enquiryFilter, createdAt: todayRange } }),
    prisma.enquiry.count({ where: { ...enquiryFilter, createdAt: weekRange } }),
    prisma.enquiry.count({ where: { ...enquiryFilter, createdAt: monthRange } }),
    prisma.enquiry.count({ where: { ...enquiryFilter, status: { in: ["NEW", "PENDING", "FOLLOW_UP_REQUIRED"] } } }),
    prisma.enquiry.count({ where: { ...enquiryFilter, status: "CONTACTED" } }),
    prisma.enquiry.count({ where: { ...enquiryFilter, status: "CONVERTED" } }),
    prisma.enquiry.count({ where: { ...enquiryFilter, status: { in: ["CLOSED", "NOT_INTERESTED"] } } }),
    prisma.enquiry.count({ where: apptFilter }),
    prisma.enquiry.count({ where: { ...apptFilter, preferredDate: todayRange } }),
    prisma.enquiry.count({
      where: {
        ...apptFilter,
        preferredDate: { gt: now },
        OR: [
          { appointmentStatus: { in: ["PENDING_CONFIRMATION", "CONFIRMED", "RESCHEDULED"] } },
          { appointmentStatus: null },
        ],
      },
    }),
    prisma.enquiry.count({ where: { ...apptFilter, appointmentStatus: "COMPLETED" } }),
    prisma.enquiry.count({
      where: {
        ...apptFilter,
        OR: [{ appointmentStatus: "PENDING_CONFIRMATION" }, { appointmentStatus: null }],
      },
    }),
    prisma.enquiry.count({
      where: {
        ...apptFilter,
        appointmentStatus: { in: ["CANCELLED_BY_PATIENT", "CANCELLED_BY_DOCTOR"] },
      },
    }),
    prisma.enquiry.count({ where: { ...apptFilter, appointmentStatus: "REJECTED" } }),
    prisma.businessCategory.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
      select: { id: true, name: true, slug: true },
    }),
    prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return NextResponse.json({
    enquiriesOverview: {
      total: totalEnquiries,
      today: todayEnquiries,
      week: weekEnquiries,
      month: monthEnquiries,
      pending: pendingEnquiries,
      contacted: contactedEnquiries,
      converted: convertedEnquiries,
      closed: closedEnquiries,
    },
    appointmentsOverview: {
      total: totalAppointments,
      today: todayAppointments,
      upcoming: upcomingAppointments,
      completed: completedAppointments,
      pendingConfirmation: pendingConfirmAppointments,
      cancelled: cancelledAppointments,
      rejected: rejectedAppointments,
    },
    categories,
    admins,
  });
}
