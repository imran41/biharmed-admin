import type { AppointmentStatus, EnquiryStatus, Prisma } from "@prisma/client";

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  NEW: "New",
  PENDING: "Pending",
  CONTACTED: "Contacted",
  FOLLOW_UP_REQUIRED: "Follow-up Required",
  CONVERTED: "Converted to Appointment",
  NOT_INTERESTED: "Not Interested",
  CLOSED: "Closed",
  SPAM: "Spam",
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDING_CONFIRMATION: "Pending Confirmation",
  CONFIRMED: "Confirmed",
  RESCHEDULED: "Rescheduled",
  COMPLETED: "Completed",
  CANCELLED_BY_PATIENT: "Cancelled by Patient",
  CANCELLED_BY_DOCTOR: "Cancelled by Doctor / Clinic",
  REJECTED: "Rejected",
  NO_SHOW: "No Show",
};

function getISTParts(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).formatToParts(d);

  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return map;
}

export function formatDateIST(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const p = getISTParts(date);
  return `${p.day}-${p.month}-${p.year}`;
}

export function formatTimeIST(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const p = getISTParts(date);
  return `${p.hour}:${p.minute} ${(p.dayPeriod || "").toUpperCase()}`;
}

export function formatTimestampIST(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const p = getISTParts(date);
  return `${p.day}-${p.month}-${p.year}, ${p.hour}:${p.minute}:${p.second} ${(p.dayPeriod || "").toUpperCase()}`;
}

export function resolveDateRange(
  preset: string | null,
  fromStr?: string | null,
  toStr?: string | null
): { gte?: Date; lte?: Date } {
  // Current date in IST (YYYY-MM-DD)
  const nowIst = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  const y = nowIst.getFullYear();
  const m = nowIst.getMonth();
  const d = nowIst.getDate();

  const istStart = (yr: number, mo: number, dy: number) =>
    new Date(`${yr}-${String(mo + 1).padStart(2, "0")}-${String(dy).padStart(2, "0")}T00:00:00+05:30`);
  const istEnd = (yr: number, mo: number, dy: number) =>
    new Date(`${yr}-${String(mo + 1).padStart(2, "0")}-${String(dy).padStart(2, "0")}T23:59:59.999+05:30`);

  switch (preset) {
    case "TODAY":
      return { gte: istStart(y, m, d), lte: istEnd(y, m, d) };
    case "YESTERDAY": {
      const yest = new Date(y, m, d - 1);
      return {
        gte: istStart(yest.getFullYear(), yest.getMonth(), yest.getDate()),
        lte: istEnd(yest.getFullYear(), yest.getMonth(), yest.getDate()),
      };
    }
    case "LAST_7_DAYS": {
      const start = new Date(y, m, d - 6);
      return {
        gte: istStart(start.getFullYear(), start.getMonth(), start.getDate()),
        lte: istEnd(y, m, d),
      };
    }
    case "LAST_30_DAYS": {
      const start = new Date(y, m, d - 29);
      return {
        gte: istStart(start.getFullYear(), start.getMonth(), start.getDate()),
        lte: istEnd(y, m, d),
      };
    }
    case "THIS_MONTH":
      return { gte: istStart(y, m, 1), lte: istEnd(y, m, d) };
    case "PREVIOUS_MONTH": {
      const prevStart = new Date(y, m - 1, 1);
      const prevEnd = new Date(y, m, 0);
      return {
        gte: istStart(prevStart.getFullYear(), prevStart.getMonth(), 1),
        lte: istEnd(prevEnd.getFullYear(), prevEnd.getMonth(), prevEnd.getDate()),
      };
    }
    case "CUSTOM": {
      const res: { gte?: Date; lte?: Date } = {};
      if (fromStr) res.gte = new Date(`${fromStr}T00:00:00+05:30`);
      if (toStr) res.lte = new Date(`${toStr}T23:59:59.999+05:30`);
      return res;
    }
    default: {
      if (fromStr || toStr) {
        const res: { gte?: Date; lte?: Date } = {};
        if (fromStr) res.gte = new Date(`${fromStr}T00:00:00+05:30`);
        if (toStr) res.lte = new Date(`${toStr}T23:59:59.999+05:30`);
        return res;
      }
      return {};
    }
  }
}

export function buildEnquiryWhere(
  sp: URLSearchParams,
  mode: "ENQUIRY" | "APPOINTMENT"
): Prisma.EnquiryWhereInput {
  const and: Prisma.EnquiryWhereInput[] = [];

  if (mode === "APPOINTMENT") {
    and.push({ enquiryType: "APPOINTMENT" });
  } else {
    and.push({ enquiryType: { in: ["ENQUIRY", "CALLBACK", "WHATSAPP_INTENT"] } });
  }

  const idsParam = sp.get("ids");
  if (idsParam) {
    const ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean);
    if (ids.length > 0) {
      and.push({ id: { in: ids } });
    }
  }

  const datePreset = sp.get("datePreset");
  const fromDate = sp.get("fromDate");
  const toDate = sp.get("toDate");
  const dateField = sp.get("dateField") === "preferredDate" ? "preferredDate" : "createdAt";
  const range = resolveDateRange(datePreset, fromDate, toDate);
  if (range.gte || range.lte) {
    and.push({ [dateField]: range });
  }

  const q = sp.get("q")?.trim();
  if (q) {
    and.push({
      OR: [
        { id: { contains: q, mode: "insensitive" } },
        { customerName: { contains: q, mode: "insensitive" } },
        { customerPhone: { contains: q, mode: "insensitive" } },
        { message: { contains: q, mode: "insensitive" } },
        { business: { name: { contains: q, mode: "insensitive" } } },
        { doctor: { name: { contains: q, mode: "insensitive" } } },
        { business: { doctors: { some: { name: { contains: q, mode: "insensitive" } } } } },
      ],
    });
  }

  const doctorName = sp.get("doctorName")?.trim();
  if (doctorName) {
    and.push({
      OR: [
        { doctor: { name: { contains: doctorName, mode: "insensitive" } } },
        { business: { doctors: { some: { name: { contains: doctorName, mode: "insensitive" } } } } },
        { business: { name: { contains: doctorName, mode: "insensitive" }, businessType: "DOCTOR" } },
      ],
    });
  }

  const clinicName = sp.get("clinicName")?.trim();
  if (clinicName) {
    and.push({
      business: { name: { contains: clinicName, mode: "insensitive" } },
    });
  }

  const businessId = sp.get("businessId")?.trim();
  if (businessId) {
    and.push({ businessId });
  }

  const doctorId = sp.get("doctorId")?.trim();
  if (doctorId) {
    and.push({ doctorId });
  }

  const categoryId = sp.get("categoryId")?.trim();
  if (categoryId) {
    and.push({ business: { categoryId } });
  }

  const city = sp.get("city")?.trim();
  if (city) {
    and.push({ business: { location: { city: { equals: city, mode: "insensitive" } } } });
  }

  const status = sp.get("status")?.trim();
  if (status && mode === "ENQUIRY") {
    and.push({ status: status as EnquiryStatus });
  }

  const appointmentStatus = sp.get("appointmentStatus")?.trim();
  if (appointmentStatus && mode === "APPOINTMENT") {
    if (appointmentStatus === "PENDING_CONFIRMATION") {
      and.push({
        OR: [{ appointmentStatus: "PENDING_CONFIRMATION" }, { appointmentStatus: null }],
      });
    } else {
      and.push({ appointmentStatus: appointmentStatus as AppointmentStatus });
    }
  }

  const patientName = sp.get("patientName")?.trim();
  if (patientName) {
    and.push({ customerName: { contains: patientName, mode: "insensitive" } });
  }

  const patientPhone = sp.get("patientPhone")?.trim();
  if (patientPhone) {
    and.push({ customerPhone: { contains: patientPhone, mode: "insensitive" } });
  }

  const assignedAdminId = sp.get("assignedAdminId")?.trim();
  if (assignedAdminId) {
    and.push({ assignedAdminId });
  }

  const source = sp.get("source")?.trim();
  if (source) {
    and.push({ source: { equals: source, mode: "insensitive" } });
  }

  return { AND: and };
}

function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? "" : String(value);
  // Protect against CSV formula injection in Excel
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSafeCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  // UTF-8 BOM for Microsoft Excel compatibility with Hindi & English text
  return "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
}
