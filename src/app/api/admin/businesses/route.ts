import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import {
  buildBusinessOrderBy,
  buildBusinessWhere,
} from "@/lib/admin-businesses";
import { formatDateIST } from "@/lib/admin-enquiries";

export async function GET(req: Request) {
  try {
    const authCheck = await requireRole(["ADMIN"]);
    if (authCheck.error || !authCheck.session) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 20)));
  const sortBy = searchParams.get("sortBy") || "registeredAt";
  const sortOrder = searchParams.get("sortOrder") || "desc";
  const includeAnalytics = searchParams.get("includeAnalytics") !== "false";

  const where = buildBusinessWhere(searchParams);
  const orderBy = buildBusinessOrderBy(sortBy, sortOrder);

  const now = new Date();
  // IST start of today & start of month (UTC+05:30)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(now.getTime() + istOffsetMs);
  const todayStartIst = new Date(
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate(), 0, 0, 0) -
      istOffsetMs
  );
  const monthStartIst = new Date(
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), 1, 0, 0, 0) - istOffsetMs
  );

  const [total, businesses, categories, summaryRows] = await Promise.all([
    prisma.business.count({ where }),
    prisma.business.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        location: {
          select: { id: true, city: true, locality: true, state: true, pinCode: true },
        },
        owner: {
          select: {
            id: true,
            companyName: true,
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        },
        doctors: {
          select: {
            id: true,
            name: true,
            specialization: true,
            qualification: true,
            consultationFee: true,
            isVerified: true,
          },
        },
        _count: {
          select: {
            services: true,
            branches: true,
            enquiries: true,
            reviews: true,
          },
        },
      },
    }),
    prisma.businessCategory.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true },
    }),
    prisma.$queryRaw<
      {
        totalListings: number;
        newToday: number;
        pendingApproval: number;
        approvedListings: number;
        rejectedListings: number;
        suspendedListings: number;
        inactiveListings: number;
        deletedListings: number;
        listingsThisMonth: number;
      }[]
    >`
      SELECT
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL)::int AS "totalListings",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "registeredAt" >= ${todayStartIst})::int AS "newToday",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND status = 'PENDING')::int AS "pendingApproval",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND status = 'APPROVED')::int AS "approvedListings",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND status = 'REJECTED')::int AS "rejectedListings",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND status = 'SUSPENDED')::int AS "suspendedListings",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND status = 'INACTIVE')::int AS "inactiveListings",
        COUNT(*) FILTER (WHERE "deletedAt" IS NOT NULL)::int AS "deletedListings",
        COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "registeredAt" >= ${monthStartIst})::int AS "listingsThisMonth"
      FROM businesses
    `,
  ]);

  const summary = summaryRows[0] || {
    totalListings: 0,
    newToday: 0,
    pendingApproval: 0,
    approvedListings: 0,
    rejectedListings: 0,
    suspendedListings: 0,
    inactiveListings: 0,
    deletedListings: 0,
    listingsThisMonth: 0,
  };

  let analytics = null;
  if (includeAnalytics) {
    const allActive = await prisma.business.findMany({
      where: { deletedAt: null },
      select: {
        registeredAt: true,
        approvedAt: true,
        category: { select: { name: true } },
        location: { select: { city: true } },
      },
    });

    const dailyMap = new Map<string, number>();
    const approvalMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();
    const categoryMap = new Map<string, number>();
    const districtMap = new Map<string, number>();

    let totalApprovalMs = 0;
    let approvedWithDates = 0;

    // Seed last 14 days
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const label = formatDateIST(d);
      dailyMap.set(label, 0);
      approvalMap.set(label, 0);
    }

    for (const row of allActive) {
      const regDay = formatDateIST(row.registeredAt);
      if (dailyMap.has(regDay)) {
        dailyMap.set(regDay, (dailyMap.get(regDay) || 0) + 1);
      }
      const regIst = new Date(row.registeredAt.getTime() + istOffsetMs);
      const monthKey = `${String(regIst.getUTCMonth() + 1).padStart(2, "0")}-${regIst.getUTCFullYear()}`;
      monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);

      if (row.approvedAt) {
        const appDay = formatDateIST(row.approvedAt);
        if (approvalMap.has(appDay)) {
          approvalMap.set(appDay, (approvalMap.get(appDay) || 0) + 1);
        }
        const diff = row.approvedAt.getTime() - row.registeredAt.getTime();
        if (diff >= 0) {
          totalApprovalMs += diff;
          approvedWithDates += 1;
        }
      }

      const catName = row.category.name;
      categoryMap.set(catName, (categoryMap.get(catName) || 0) + 1);

      const distName = row.location.city;
      districtMap.set(distName, (districtMap.get(distName) || 0) + 1);
    }

    analytics = {
      dailyRegistrations: Array.from(dailyMap.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      approvalTrends: Array.from(approvalMap.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      monthlyRegistrations: Array.from(monthlyMap.entries())
        .slice(-6)
        .map(([month, count]) => ({ month, count })),
      categoryWise: Array.from(categoryMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      districtWise: Array.from(districtMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      averageApprovalHours:
        approvedWithDates > 0
          ? Number((totalApprovalMs / approvedWithDates / 3600000).toFixed(1))
          : 0,
    };
  }

  return NextResponse.json({
    businesses,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    categories,
    summary,
    analytics,
  });
  } catch (err) {
    console.error("Admin businesses GET error:", err);
    return NextResponse.json(
      { error: "Failed to load business listings from database" },
      { status: 500 }
    );
  }
}
