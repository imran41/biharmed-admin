import * as XLSX from "xlsx";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { logAudit } from "@/lib/security";
import { buildSafeCsv } from "@/lib/admin-enquiries";
import {
  BUSINESS_EXPORT_HEADERS,
  buildBusinessOrderBy,
  buildBusinessWhere,
  formatBusinessExportValues,
} from "@/lib/admin-businesses";

export async function GET(req: Request) {
  const authCheck = await requireRole(["ADMIN"]);
  if (authCheck.error || !authCheck.session) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get("format") || "csv").toLowerCase();
  const sortBy = searchParams.get("sortBy") || "registeredAt";
  const sortOrder = searchParams.get("sortOrder") || "desc";

  const where = buildBusinessWhere(searchParams);
  const orderBy = buildBusinessOrderBy(sortBy, sortOrder);

  const businesses = await prisma.business.findMany({
    where,
    orderBy,
    include: {
      category: { select: { name: true } },
      location: {
        select: { city: true, locality: true, state: true, pinCode: true },
      },
      owner: { select: { companyName: true, user: { select: { name: true } } } },
      doctors: { select: { name: true, specialization: true } },
    },
  });

  const rows = businesses.map((b) => formatBusinessExportValues(b));

  await logAudit({
    actorId: authCheck.session.user.id,
    action: "ADMIN_EXPORT_BUSINESSES",
    entityType: "BUSINESS",
    entityId: "EXPORT",
    details: {
      format,
      count: businesses.length,
      filters: Object.fromEntries(searchParams.entries()),
    },
  });

  const dateTag = new Date().toISOString().slice(0, 10);

  if (format === "xlsx") {
    const aoa = [BUSINESS_EXPORT_HEADERS, ...rows];
    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet["!cols"] = [
      { wch: 24 },
      { wch: 22 },
      { wch: 28 },
      { wch: 20 },
      { wch: 22 },
      { wch: 15 },
      { wch: 24 },
      { wch: 32 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 24 },
      { wch: 16 },
      { wch: 24 },
      { wch: 20 },
      { wch: 14 },
      { wch: 24 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "BiharMed Listings");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="biharmed-business-listings-${dateTag}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const csv = buildSafeCsv(BUSINESS_EXPORT_HEADERS, rows);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="biharmed-business-listings-${dateTag}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
