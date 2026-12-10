import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { resolveDateRange } from "@/lib/admin-enquiries";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { searchParams } = new URL(req.url);
  const activityType = searchParams.get("activityType")?.trim();
  const performedById = searchParams.get("performedById")?.trim();
  const datePreset = searchParams.get("datePreset");
  const fromDate = searchParams.get("fromDate");
  const toDate = searchParams.get("toDate");
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 30)));

  const where: Prisma.RecordActivityWhereInput = {};
  if (activityType) where.activityType = activityType;
  if (performedById) where.performedById = performedById;

  const range = resolveDateRange(datePreset, fromDate, toDate);
  if (range.gte || range.lte) {
    where.createdAt = range;
  }

  const [total, items] = await Promise.all([
    prisma.recordActivity.count({ where }),
    prisma.recordActivity.findMany({
      where,
      include: {
        enquiry: { select: { id: true, enquiryType: true, customerName: true } },
      },
      orderBy: { createdAt: "desc" },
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
