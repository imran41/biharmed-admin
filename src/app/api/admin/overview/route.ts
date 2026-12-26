import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET() {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const [
    businesses,
    categories,
    locations,
    verifications,
    reviews,
    complaints,
    payments,
    auditLogs,
    enquiries,
    usersCount,
    enquiriesCount,
  ] = await Promise.all([
    prisma.business.findMany({
      include: {
        category: { select: { name: true } },
        location: { select: { city: true, locality: true } },
        owner: { include: { user: { select: { name: true, email: true } } } },
        doctors: { select: { id: true, name: true, specialization: true } },
        services: { select: { id: true, name: true, priceMin: true } },
        branches: { select: { id: true, branchName: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.businessCategory.findMany({ orderBy: { displayOrder: "asc" } }),
    prisma.location.findMany({
      where: { state: { equals: "Bihar", mode: "insensitive" } },
      orderBy: [{ city: "asc" }, { locality: "asc" }],
    }),
    prisma.verificationRequest.findMany({
      include: {
        business: { select: { name: true, slug: true } },
        submittedBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.findMany({
      where: { status: { not: "REMOVED" } },
      include: {
        business: { select: { name: true } },
        user: { select: { name: true, email: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 50,
    }),
    prisma.complaint.findMany({
      include: { business: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.payment.findMany({
      include: {
        user: { select: { name: true, email: true } },
        business: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.auditLog.findMany({
      include: { actor: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.enquiry.findMany({
      include: {
        business: { select: { name: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.user.count(),
    prisma.enquiry.count(),
  ]);

  return NextResponse.json({
    businesses,
    categories,
    locations,
    verifications,
    reviews,
    complaints,
    payments,
    auditLogs,
    enquiries,
    stats: {
      totalBusinesses: businesses.length,
      pendingApprovals: businesses.filter((b) => b.status === "PENDING").length,
      usersCount,
      enquiriesCount,
    },
  });
}
