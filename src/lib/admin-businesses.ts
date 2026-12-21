import { ListingStatus, Prisma } from "@prisma/client";
import {
  formatDateIST,
  formatTimestampIST,
  resolveDateRange,
} from "@/lib/admin-enquiries";

export function buildBusinessWhere(
  searchParams: URLSearchParams
): Prisma.BusinessWhereInput {
  const view = searchParams.get("view") || "active";
  const status = searchParams.get("status") || "";
  const categoryId = searchParams.get("categoryId") || "";
  const district = searchParams.get("district") || "";
  const q = (searchParams.get("q") || "").trim();
  const dateField = searchParams.get("dateField") || "registeredAt";
  const datePreset = searchParams.get("datePreset") || "";
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const idsParam = searchParams.get("ids");

  const andConditions: Prisma.BusinessWhereInput[] = [];

  if (view === "deleted") {
    andConditions.push({ deletedAt: { not: null } });
  } else {
    andConditions.push({ deletedAt: null });
  }

  if (idsParam) {
    const ids = idsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length > 0) {
      andConditions.push({ id: { in: ids } });
    }
  }

  if (
    status &&
    status !== "ALL" &&
    ["PENDING", "APPROVED", "REJECTED", "SUSPENDED", "INACTIVE"].includes(status)
  ) {
    andConditions.push({ status: status as ListingStatus });
  }

  if (categoryId && categoryId !== "ALL") {
    andConditions.push({ categoryId });
  }

  if (district && district !== "ALL") {
    andConditions.push({
      location: {
        city: { equals: district, mode: "insensitive" },
      },
    });
  }

  if (datePreset || from || to) {
    const range = resolveDateRange(datePreset || "CUSTOM", from, to);
    if (range.gte || range.lte) {
      const targetField =
        dateField === "approvedAt"
          ? "approvedAt"
          : dateField === "updatedAt"
            ? "updatedAt"
            : "registeredAt";
      andConditions.push({
        [targetField]: {
          ...(range.gte ? { gte: range.gte } : {}),
          ...(range.lte ? { lte: range.lte } : {}),
        },
      });
    }
  }

  if (q) {
    andConditions.push({
      OR: [
        { id: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { addressLine1: { contains: q, mode: "insensitive" } },
        { category: { name: { contains: q, mode: "insensitive" } } },
        { location: { city: { contains: q, mode: "insensitive" } } },
        { location: { locality: { contains: q, mode: "insensitive" } } },
        { location: { pinCode: { contains: q, mode: "insensitive" } } },
        {
          doctors: {
            some: {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { specialization: { contains: q, mode: "insensitive" } },
              ],
            },
          },
        },
        {
          owner: {
            user: {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
              ],
            },
          },
        },
      ],
    });
  }

  return andConditions.length > 0 ? { AND: andConditions } : {};
}

export function buildBusinessOrderBy(
  sortBy: string,
  sortOrder: string
): Prisma.BusinessOrderByWithRelationInput[] {
  const dir: Prisma.SortOrder = sortOrder === "asc" ? "asc" : "desc";
  switch (sortBy) {
    case "name":
      return [{ name: dir }];
    case "status":
      return [{ status: dir }, { registeredAt: "desc" }];
    case "approvedAt":
      return [{ approvedAt: dir }, { registeredAt: "desc" }];
    case "updatedAt":
      return [{ updatedAt: dir }];
    case "registeredAt":
    default:
      return [{ registeredAt: dir }];
  }
}

export interface ExportableBusiness {
  id: string;
  name: string;
  businessType: string;
  phone: string;
  email: string | null;
  addressLine1: string;
  status: string;
  registeredAt: Date;
  approvedAt: Date | null;
  approvedByName: string | null;
  updatedAt: Date;
  category: { name: string };
  location: { city: string; locality: string; state: string; pinCode: string };
  owner?: { companyName?: string | null; user: { name: string } } | null;
  doctors: { name: string; specialization: string }[];
}

export const BUSINESS_EXPORT_HEADERS = [
  "Business ID",
  "Doctor Name",
  "Clinic / Hospital / Health Center Name",
  "Category",
  "Specialization",
  "Phone Number",
  "Email",
  "Address",
  "City",
  "District",
  "Registration Date (IST)",
  "Registration Timestamp (IST)",
  "Approval Date (IST)",
  "Approval Timestamp (IST)",
  "Approved By",
  "Listing Status",
  "Last Updated Timestamp (IST)",
];

export function formatBusinessExportValues(b: ExportableBusiness): string[] {
  const doctorNames =
    b.doctors.length > 0
      ? b.doctors.map((d) => d.name).join("; ")
      : b.owner?.user?.name || (b.businessType === "DOCTOR" ? b.name : "—");
  const facilityName =
    b.owner?.companyName && b.owner.companyName !== doctorNames
      ? b.owner.companyName
      : b.businessType === "DOCTOR" && b.name === doctorNames
        ? "Independent Practice"
        : b.name;
  const specializations =
    b.doctors.length > 0
      ? Array.from(new Set(b.doctors.map((d) => d.specialization))).join("; ")
      : b.category.name;

  return [
    b.id,
    doctorNames,
    facilityName,
    b.category.name,
    specializations,
    b.phone,
    b.email || "—",
    `${b.addressLine1}, ${b.location.locality} (${b.location.pinCode})`,
    b.location.city,
    b.location.city,
    formatDateIST(b.registeredAt),
    formatTimestampIST(b.registeredAt),
    b.approvedAt ? formatDateIST(b.approvedAt) : "Pending",
    b.approvedAt ? formatTimestampIST(b.approvedAt) : "Pending",
    b.approvedByName || (b.approvedAt ? "Admin" : "Pending"),
    b.status,
    formatTimestampIST(b.updatedAt),
  ];
}
