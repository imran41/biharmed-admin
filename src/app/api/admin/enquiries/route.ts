import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { buildEnquiryWhere } from "@/lib/admin-enquiries";

export async function GET(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") === "APPOINTMENT" ? "APPOINTMENT" : "ENQUIRY";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 20)));
  const sortBy = searchParams.get("sortBy") || (mode === "APPOINTMENT" ? "preferredDate" : "createdAt");
  const sortDir = searchParams.get("sortDir") === "asc" ? "asc" : "desc";

  const where = buildEnquiryWhere(searchParams, mode);

  const orderBy =
    sortBy === "customerName"
      ? { customerName: sortDir as "asc" | "desc" }
      : sortBy === "status"
      ? mode === "APPOINTMENT"
        ? { appointmentStatus: sortDir as "asc" | "desc" }
        : { status: sortDir as "asc" | "desc" }
      : sortBy === "preferredDate"
      ? { preferredDate: sortDir as "asc" | "desc" }
      : { createdAt: sortDir as "asc" | "desc" };

  const [total, items] = await Promise.all([
    prisma.enquiry.count({ where }),
    prisma.enquiry.findMany({
      where,
      include: {
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            businessType: true,
            category: { select: { id: true, name: true } },
            location: { select: { city: true, locality: true } },
            doctors: { select: { id: true, name: true, specialization: true }, take: 3 },
          },
        },
        doctor: { select: { id: true, name: true, specialization: true } },
        assignedAdmin: { select: { id: true, name: true, email: true } },
      },
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return NextResponse.json({
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}
