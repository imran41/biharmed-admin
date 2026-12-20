import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const role = searchParams.get("role") || "ALL";
  const status = searchParams.get("status") || "ALL";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));

  const andConditions: Prisma.UserWhereInput[] = [];

  if (role !== "ALL" && ["CUSTOMER", "BUSINESS_OWNER", "ADMIN"].includes(role)) {
    andConditions.push({ role: role as UserRole });
  }
  if (status === "ACTIVE") {
    andConditions.push({ isActive: true });
  } else if (status === "SUSPENDED") {
    andConditions.push({ isActive: false });
  }
  if (q) {
    andConditions.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.UserWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};

  const [total, users, summaryRows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        emailVerified: true,
        createdAt: true,
        businessOwner: {
          select: {
            companyName: true,
            medicalRegNo: true,
            _count: { select: { businesses: true } },
          },
        },
        _count: {
          select: { enquiries: true, reviews: true },
        },
      },
    }),
    prisma.$queryRaw<
      {
        totalUsers: number;
        patients: number;
        doctors: number;
        admins: number;
        activeUsers: number;
        suspendedUsers: number;
      }[]
    >`
      SELECT
        COUNT(*)::int AS "totalUsers",
        COUNT(*) FILTER (WHERE role = 'CUSTOMER')::int AS "patients",
        COUNT(*) FILTER (WHERE role = 'BUSINESS_OWNER')::int AS "doctors",
        COUNT(*) FILTER (WHERE role = 'ADMIN')::int AS "admins",
        COUNT(*) FILTER (WHERE "isActive" = true)::int AS "activeUsers",
        COUNT(*) FILTER (WHERE "isActive" = false)::int AS "suspendedUsers"
      FROM users
    `,
  ]);

  return NextResponse.json({
    users,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    summary: summaryRows[0] || {
      totalUsers: 0,
      patients: 0,
      doctors: 0,
      admins: 0,
      activeUsers: 0,
      suspendedUsers: 0,
    },
  });
}
