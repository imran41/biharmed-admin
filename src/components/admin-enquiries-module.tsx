"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Download,
  Filter,
  RotateCcw,
  Search,
  X,
  CheckCircle2,
  Clock,
  Calendar,
  FileText,
  Activity,
  BarChart3,
  ArrowUpDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  APPOINTMENT_STATUS_LABELS,
  ENQUIRY_STATUS_LABELS,
  formatDateIST,
  formatTimeIST,
  formatTimestampIST,
} from "@/lib/admin-enquiries";
import type { AppointmentStatus, EnquiryStatus } from "@prisma/client";

interface StatsData {
  enquiriesOverview: {
    total: number;
    today: number;
    week: number;
    month: number;
    pending: number;
    contacted: number;
    converted: number;
    closed: number;
  };
  appointmentsOverview: {
    total: number;
    today: number;
    upcoming: number;
    completed: number;
    pendingConfirmation: number;
    cancelled: number;
    rejected: number;
  };
  categories: { id: string; name: string; slug: string }[];
  admins: { id: string; name: string; email: string }[];
}

interface RecordRow {
  id: string;
  businessId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  enquiryType: string;
  source: string;
  message: string;
  preferredDate: string | null;
  status: EnquiryStatus;
  appointmentStatus: AppointmentStatus | null;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
  business: {
    id: string;
    name: string;
    phone: string;
    category: { id: string; name: string };
    location: { city: string; locality: string };
    doctors: { id: string; name: string; specialization: string }[];
  };
  doctor: { id: string; name: string; specialization: string } | null;
  assignedAdmin: { id: string; name: string; email: string } | null;
}

interface RecordDetail extends RecordRow {
  activities: {
    id: string;
    activityType: string;
    description: string;
    performedByName: string;
    createdAt: string;
  }[];
}

interface ActivityLogRow {
  id: string;
  activityType: string;
  enquiryId: string;
  description: string;
  performedByName: string;
  createdAt: string;
  enquiry: { id: string; enquiryType: string; customerName: string };
}

interface ReportsData {
  summary: {
    totalEnquiries: number;
    totalAppointments: number;
    convertedCount: number;
    conversionRate: number;
    cancelledCount: number;
    cancellationRate: number;
  };
  dailyEnquiries: { label: string; count: number }[];
  dailyAppointments: { label: string; count: number }[];
  enquiriesByCategory: { label: string; count: number }[];
  appointmentsByCategory: { label: string; count: number }[];
  topDoctors: { label: string; count: number }[];
  topClinics: { label: string; count: number }[];
  activeLocations: { label: string; count: number }[];
}

export function AdminOverviewCards({
  stats,
  onNavigate,
}: {
  stats: StatsData | null;
  onNavigate: (tab: "enquiries" | "appointments") => void;
}) {
  if (!stats) {
    return <p className="text-sm text-slate-500">Loading live overview...</p>;
  }

  const eq = stats.enquiriesOverview;
  const ap = stats.appointmentsOverview;

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#28328C]">Enquiries Overview</h2>
          <Button size="sm" variant="outline" onClick={() => onNavigate("enquiries")}>
            Manage Enquiries
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: "Total", val: eq.total },
            { label: "Today", val: eq.today },
            { label: "This Week", val: eq.week },
            { label: "This Month", val: eq.month },
            { label: "Pending", val: eq.pending },
            { label: "Contacted", val: eq.contacted },
            { label: "Converted", val: eq.converted },
            { label: "Closed", val: eq.closed },
          ].map((c) => (
            <Card key={c.label}>
              <CardContent className="pt-4 pb-4">
                <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
                <p className="mt-1 text-xl font-extrabold text-[#28328C]">{c.val}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#28328C]">Appointments Overview</h2>
          <Button size="sm" variant="outline" onClick={() => onNavigate("appointments")}>
            Manage Appointments
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            { label: "Total", val: ap.total },
            { label: "Today", val: ap.today },
            { label: "Upcoming", val: ap.upcoming },
            { label: "Completed", val: ap.completed },
            { label: "Pending Confirm", val: ap.pendingConfirmation },
            { label: "Cancelled", val: ap.cancelled },
            { label: "Rejected", val: ap.rejected },
          ].map((c) => (
            <Card key={c.label}>
              <CardContent className="pt-4 pb-4">
                <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
                <p className="mt-1 text-xl font-extrabold text-[#14BEF0]">{c.val}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EnquiriesAppointmentsManager({
  mode,
  stats,
  onNotify,
  onStatsRefresh,
}: {
  mode: "ENQUIRY" | "APPOINTMENT";
  stats: StatsData | null;
  onNotify: (msg: string) => void;
  onStatsRefresh: () => void;
}) {
  const [items, setItems] = useState<RecordRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Filters
  const [q, setQ] = useState("");
  const [datePreset, setDatePreset] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dateField, setDateField] = useState(
    mode === "APPOINTMENT" ? "preferredDate" : "createdAt"
  );
  const [doctorName, setDoctorName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [assignedAdminId, setAssignedAdminId] = useState("");
  const [source, setSource] = useState("");
  const [sortBy, setSortBy] = useState(
    mode === "APPOINTMENT" ? "preferredDate" : "createdAt"
  );
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // Detail Drawer
  const [detail, setDetail] = useState<RecordDetail | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [rescheduleInput, setRescheduleInput] = useState("");
  const [convertInput, setConvertInput] = useState("");

  const buildQueryString = useCallback(
    (includePage = true, overrideIds?: string[]) => {
      const p = new URLSearchParams();
      p.set("mode", mode);
      if (q) p.set("q", q);
      if (datePreset) p.set("datePreset", datePreset);
      if (fromDate) p.set("fromDate", fromDate);
      if (toDate) p.set("toDate", toDate);
      p.set("dateField", dateField);
      if (doctorName) p.set("doctorName", doctorName);
      if (clinicName) p.set("clinicName", clinicName);
      if (businessId) p.set("businessId", businessId);
      if (categoryId) p.set("categoryId", categoryId);
      if (statusFilter) {
        p.set(mode === "APPOINTMENT" ? "appointmentStatus" : "status", statusFilter);
      }
      if (patientName) p.set("patientName", patientName);
      if (patientPhone) p.set("patientPhone", patientPhone);
      if (assignedAdminId) p.set("assignedAdminId", assignedAdminId);
      if (source) p.set("source", source);
      p.set("sortBy", sortBy);
      p.set("sortDir", sortDir);
      if (includePage) {
        p.set("page", String(page));
        p.set("limit", "20");
      }
      if (overrideIds && overrideIds.length > 0) {
        p.set("ids", overrideIds.join(","));
      }
      return p.toString();
    },
    [
      mode,
      q,
      datePreset,
      fromDate,
      toDate,
      dateField,
      doctorName,
      clinicName,
      businessId,
      categoryId,
      statusFilter,
      patientName,
      patientPhone,
      assignedAdminId,
      source,
      sortBy,
      sortDir,
      page,
    ]
  );

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/enquiries?${buildQueryString(true)}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  function resetAll() {
    setQ("");
    setDatePreset("");
    setFromDate("");
    setToDate("");
    setDoctorName("");
    setClinicName("");
    setBusinessId("");
    setCategoryId("");
    setStatusFilter("");
    setPatientName("");
    setPatientPhone("");
    setAssignedAdminId("");
    setSource("");
    setSelectedIds([]);
    setPage(1);
  }

  async function openDetail(id: string) {
    const res = await fetch(`/api/admin/enquiries/${id}`);
    if (res.ok) {
      const data = await res.json();
      setDetail(data.record);
      setNotesDraft(data.record.adminNotes || "");
    }
  }

  async function patchRecord(id: string, payload: Record<string, unknown>, msg: string) {
    const res = await fetch(`/api/admin/enquiries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.requiresOverride) {
        const ok = window.confirm(
          `${data.error}\n\nDo you want to explicitly override and record this in the audit trail?`
        );
        if (ok) {
          await patchRecord(id, { ...payload, forceCompleteOverride: true }, msg);
        }
        return;
      }
      onNotify(data.error || "Update failed");
      return;
    }
    onNotify(msg);
    fetchRecords();
    onStatsRefresh();
    if (detail?.id === id) {
      openDetail(id);
    }
  }

  function handleExportCsv(onlySelected = false) {
    const qs = buildQueryString(
      false,
      onlySelected ? selectedIds : undefined
    );
    window.location.href = `/api/admin/export?${qs}`;
    onNotify(
      onlySelected
        ? `Exporting ${selectedIds.length} selected records to CSV...`
        : `Exporting all ${total} matching records to CSV...`
    );
  }

  async function handleBulkStatus(targetStatus: string) {
    if (selectedIds.length === 0) return;
    const res = await fetch("/api/admin/enquiries/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ids: selectedIds,
        mode,
        ...(mode === "APPOINTMENT"
          ? { appointmentStatus: targetStatus }
          : { status: targetStatus }),
      }),
    });
    if (res.ok) {
      onNotify(`Updated ${selectedIds.length} selected records to ${targetStatus}.`);
      setSelectedIds([]);
      fetchRecords();
      onStatsRefresh();
    } else {
      const d = await res.json();
      onNotify(d.error || "Bulk update failed");
    }
  }

  function toggleSort(col: string) {
    if (sortBy === col) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  }

  const allSelected = items.length > 0 && items.every((i) => selectedIds.includes(i.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#28328C]">
            {mode === "APPOINTMENT" ? "Appointments Management" : "Enquiries Management"}
          </h2>
          <p className="text-xs text-slate-500">
            Showing <strong>{total}</strong> matching records (All timestamps in IST)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {selectedIds.length > 0 && (
            <>
              {mode === "APPOINTMENT" ? (
                <>
                  <Button size="sm" variant="teal" onClick={() => handleBulkStatus("CONFIRMED")}>
                    Confirm Selected ({selectedIds.length})
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleBulkStatus("CANCELLED_BY_DOCTOR")}>
                    Cancel Selected
                  </Button>
                </>
              ) : (
                <>
                  <Button size="sm" variant="teal" onClick={() => handleBulkStatus("CONTACTED")}>
                    Mark Contacted ({selectedIds.length})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleBulkStatus("CLOSED")}>
                    Mark Closed
                  </Button>
                </>
              )}
              <Button size="sm" variant="outline" onClick={() => handleExportCsv(true)}>
                <Download className="h-4 w-4" />
                Export Selected ({selectedIds.length})
              </Button>
            </>
          )}
          <Button size="sm" onClick={() => handleExportCsv(false)}>
            <Download className="h-4 w-4" />
            Export Filtered CSV ({total})
          </Button>
        </div>
      </div>

      {/* Advanced Filters Panel */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Filter className="h-4 w-4 text-[#14BEF0]" />
            Advanced Filters &amp; Search
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search ID, patient, phone, doctor..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="pl-9"
              />
            </div>

            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Dates</option>
              <option value="TODAY">Today</option>
              <option value="YESTERDAY">Yesterday</option>
              <option value="LAST_7_DAYS">Last 7 Days</option>
              <option value="LAST_30_DAYS">Last 30 Days</option>
              <option value="THIS_MONTH">This Month</option>
              <option value="PREVIOUS_MONTH">Previous Month</option>
              <option value="CUSTOM">Custom Date Range</option>
            </select>

            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Categories</option>
              {(stats?.categories || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Statuses</option>
              {mode === "APPOINTMENT"
                ? Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))
                : Object.entries(ENQUIRY_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
            </select>

            <Input
              placeholder="Doctor Name"
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
            />
            <Input
              placeholder="Clinic / Hospital Name"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
            />
            <Input
              placeholder="Patient Name"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
            />
            <Input
              placeholder="Patient Phone"
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
            />
            <Input
              placeholder="Business / Listing ID"
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
            />

            <select
              value={assignedAdminId}
              onChange={(e) => setAssignedAdminId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Assigned Staff</option>
              {(stats?.admins || []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.email})
                </option>
              ))}
            </select>

            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Sources</option>
              <option value="WEBSITE">Website</option>
              <option value="ADMIN_CONVERSION">Admin Conversion</option>
            </select>

            <select
              value={dateField}
              onChange={(e) => setDateField(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="createdAt">Filter by Created Date</option>
              <option value="preferredDate">Filter by Appointment Date</option>
            </select>
          </div>

          {(datePreset === "CUSTOM" || fromDate || toDate) && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-xs font-medium text-slate-600">From:</span>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-44 h-9"
              />
              <span className="text-xs font-medium text-slate-600">To:</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-44 h-9"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              size="sm"
              onClick={() => {
                setPage(1);
                fetchRecords();
              }}
            >
              Apply Filters
            </Button>
            <Button size="sm" variant="outline" onClick={resetAll}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Data Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] text-[#28328C]">
              <tr>
                <th className="p-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? items.map((i) => i.id) : [])
                    }
                  />
                </th>
                <th className="p-3 font-bold">ID</th>
                <th className="p-3 font-bold">
                  <button
                    type="button"
                    onClick={() => toggleSort("customerName")}
                    className="inline-flex items-center gap-1 cursor-pointer"
                  >
                    Patient <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="p-3 font-bold">Phone</th>
                <th className="p-3 font-bold">Doctor / Clinic</th>
                <th className="p-3 font-bold">Category</th>
                {mode === "APPOINTMENT" ? (
                  <>
                    <th className="p-3 font-bold">
                      <button
                        type="button"
                        onClick={() => toggleSort("preferredDate")}
                        className="inline-flex items-center gap-1 cursor-pointer"
                      >
                        Appt Date &amp; Time <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="p-3 font-bold">Booking Timestamp (IST)</th>
                  </>
                ) : (
                  <>
                    <th className="p-3 font-bold">Message</th>
                    <th className="p-3 font-bold">
                      <button
                        type="button"
                        onClick={() => toggleSort("createdAt")}
                        className="inline-flex items-center gap-1 cursor-pointer"
                      >
                        Enquiry Timestamp (IST) <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </>
                )}
                <th className="p-3 font-bold">
                  <button
                    type="button"
                    onClick={() => toggleSort("status")}
                    className="inline-flex items-center gap-1 cursor-pointer"
                  >
                    Status <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="p-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    Loading records...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    No matching records found.
                  </td>
                </tr>
              ) : (
                items.map((r) => {
                  const docName =
                    r.doctor?.name || r.business.doctors[0]?.name || r.business.name;
                  const apptStatus = r.appointmentStatus || "PENDING_CONFIRMATION";
                  return (
                    <tr key={r.id} className="hover:bg-[#F5F7FA]/70">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, r.id]
                                : prev.filter((x) => x !== r.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-500">
                        {r.id.slice(0, 10)}…
                      </td>
                      <td className="p-3 font-semibold text-[#28328C]">{r.customerName}</td>
                      <td className="p-3 font-medium text-[#14BEF0]">{r.customerPhone}</td>
                      <td className="p-3">
                        <p className="font-semibold text-slate-800">{docName}</p>
                        <p className="text-[11px] text-slate-500">{r.business.name}</p>
                      </td>
                      <td className="p-3">
                        <Badge variant="teal">{r.business.category.name}</Badge>
                      </td>
                      {mode === "APPOINTMENT" ? (
                        <>
                          <td className="p-3">
                            <p className="font-semibold text-emerald-700">
                              {formatDateIST(r.preferredDate)}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {formatTimeIST(r.preferredDate)}
                            </p>
                          </td>
                          <td className="p-3 text-slate-600">
                            {formatTimestampIST(r.createdAt)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="p-3 max-w-xs truncate text-slate-600" title={r.message}>
                            {r.message}
                          </td>
                          <td className="p-3 text-slate-600">
                            {formatTimestampIST(r.createdAt)}
                          </td>
                        </>
                      )}
                      <td className="p-3">
                        <Badge
                          variant={
                            (mode === "APPOINTMENT" ? apptStatus : r.status) === "CONFIRMED" ||
                            r.status === "CONVERTED" ||
                            apptStatus === "COMPLETED"
                              ? "success"
                              : apptStatus.startsWith("CANCELLED") ||
                                apptStatus === "REJECTED" ||
                                r.status === "CLOSED"
                              ? "destructive"
                              : "warning"
                          }
                        >
                          {mode === "APPOINTMENT"
                            ? APPOINTMENT_STATUS_LABELS[apptStatus]
                            : ENQUIRY_STATUS_LABELS[r.status]}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openDetail(r.id)}>
                            Details
                          </Button>
                          {mode === "APPOINTMENT" && apptStatus === "PENDING_CONFIRMATION" && (
                            <Button
                              size="sm"
                              variant="teal"
                              onClick={() =>
                                patchRecord(
                                  r.id,
                                  { appointmentStatus: "CONFIRMED" },
                                  "Appointment confirmed!"
                                )
                              }
                            >
                              Confirm
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
            <span>
              Page {page} of {totalPages} ({total} total)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Record Details Side Drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <Badge variant={detail.enquiryType === "APPOINTMENT" ? "teal" : "default"}>
                  {detail.enquiryType}
                </Badge>
                <h3 className="mt-1.5 text-lg font-extrabold text-[#28328C]">
                  {detail.customerName}
                </h3>
                <p className="font-mono text-xs text-slate-500">ID: {detail.id}</p>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Patient Information */}
            <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 space-y-1.5 text-xs">
              <p className="font-bold text-[#28328C] uppercase tracking-wider">Patient Information</p>
              <p><strong>Name:</strong> {detail.customerName}</p>
              <p><strong>Phone:</strong> {detail.customerPhone}</p>
              {detail.customerEmail && <p><strong>Email:</strong> {detail.customerEmail}</p>}
              <p><strong>Message:</strong> {detail.message}</p>
              <p><strong>Created (IST):</strong> {formatTimestampIST(detail.createdAt)}</p>
              {detail.preferredDate && (
                <p className="text-emerald-700 font-semibold">
                  <strong>Scheduled Slot (IST):</strong> {formatDateIST(detail.preferredDate)} at{" "}
                  {formatTimeIST(detail.preferredDate)}
                </p>
              )}
            </div>

            {/* Healthcare Provider Information */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5 text-xs">
              <p className="font-bold text-[#28328C] uppercase tracking-wider">
                Healthcare Provider Information
              </p>
              <p>
                <strong>Doctor:</strong>{" "}
                {detail.doctor?.name || detail.business.doctors[0]?.name || detail.business.name}
              </p>
              <p><strong>Clinic / Hospital:</strong> {detail.business.name}</p>
              <p><strong>Category:</strong> {detail.business.category.name}</p>
              <p><strong>Business Listing ID:</strong> <span className="font-mono">{detail.business.id}</span></p>
              <p><strong>Contact:</strong> {detail.business.phone}</p>
            </div>

            {/* Status & Assignment Controls */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <p className="font-bold text-[#28328C] uppercase tracking-wider">
                Manage Status &amp; Staff Assignment
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {detail.enquiryType === "APPOINTMENT" ? (
                  <div>
                    <label className="mb-1 block font-semibold">Appointment Status</label>
                    <select
                      value={detail.appointmentStatus || "PENDING_CONFIRMATION"}
                      onChange={(e) =>
                        patchRecord(
                          detail.id,
                          { appointmentStatus: e.target.value },
                          "Appointment status updated!"
                        )
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                    >
                      {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block font-semibold">Enquiry Status</label>
                    <select
                      value={detail.status}
                      onChange={(e) =>
                        patchRecord(
                          detail.id,
                          { status: e.target.value },
                          "Enquiry status updated!"
                        )
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                    >
                      {Object.entries(ENQUIRY_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block font-semibold">Assigned Admin / Staff</label>
                  <select
                    value={detail.assignedAdmin?.id || ""}
                    onChange={(e) =>
                      patchRecord(
                        detail.id,
                        { assignedAdminId: e.target.value || null },
                        "Staff assignment updated!"
                      )
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 px-2.5"
                  >
                    <option value="">Unassigned</option>
                    {(stats?.admins || []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {detail.enquiryType === "APPOINTMENT" ? (
                <div className="flex items-end gap-2 pt-1">
                  <div className="flex-1">
                    <label className="mb-1 block font-semibold">Reschedule Date &amp; Time</label>
                    <Input
                      type="datetime-local"
                      value={rescheduleInput}
                      onChange={(e) => setRescheduleInput(e.target.value)}
                      className="h-9"
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (!rescheduleInput) return;
                      patchRecord(
                        detail.id,
                        {
                          preferredDate: `${rescheduleInput}:00+05:30`,
                          appointmentStatus: "RESCHEDULED",
                        },
                        "Appointment rescheduled!"
                      );
                    }}
                  >
                    Reschedule
                  </Button>
                </div>
              ) : (
                detail.status !== "CONVERTED" && (
                  <div className="flex items-end gap-2 pt-1 border-t border-slate-100">
                    <div className="flex-1">
                      <label className="mb-1 block font-semibold text-teal-800">
                        Convert Enquiry to Appointment
                      </label>
                      <Input
                        type="datetime-local"
                        value={convertInput}
                        onChange={(e) => setConvertInput(e.target.value)}
                        className="h-9"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="teal"
                      onClick={() => {
                        if (!convertInput) return;
                        patchRecord(
                          detail.id,
                          {
                            convertToAppointment: true,
                            preferredDate: `${convertInput}:00+05:30`,
                          },
                          "Enquiry converted to Appointment!"
                        );
                      }}
                    >
                      Convert
                    </Button>
                  </div>
                )
              )}

              {/* Internal Admin Notes */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block font-semibold">
                  Internal Admin Notes (Never visible to patients or doctors)
                </label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                  placeholder="Add internal staff notes..."
                />
                <Button
                  size="sm"
                  onClick={() =>
                    patchRecord(detail.id, { adminNotes: notesDraft }, "Admin notes saved!")
                  }
                >
                  Save Internal Notes
                </Button>
              </div>
            </div>

            {/* Activity Timeline */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#28328C]">
                Activity Timeline
              </p>
              {detail.activities.length === 0 ? (
                <p className="text-xs text-slate-500">No activity events recorded yet.</p>
              ) : (
                <div className="space-y-2 border-l-2 border-[#14BEF0] pl-3">
                  {detail.activities.map((act) => (
                    <div key={act.id} className="text-xs">
                      <p className="font-semibold text-slate-900">{act.description}</p>
                      <p className="text-[11px] text-slate-500">
                        {act.activityType} • By {act.performedByName} •{" "}
                        {formatTimestampIST(act.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ActivityLogsPanel({ stats }: { stats: StatsData | null }) {
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [activityType, setActivityType] = useState("");
  const [performedById, setPerformedById] = useState("");
  const [datePreset, setDatePreset] = useState("");

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (activityType) p.set("activityType", activityType);
    if (performedById) p.set("performedById", performedById);
    if (datePreset) p.set("datePreset", datePreset);
    const res = await fetch(`/api/admin/activity-logs?${p.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setLogs(data.items || []);
      setTotal(data.total || 0);
    }
  }, [activityType, performedById, datePreset]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#28328C]">
          <Activity className="h-5 w-5 text-[#14BEF0]" />
          Immutable Activity Logs ({total})
        </h2>
        <p className="text-xs text-slate-500">
          Read-only audit trail of enquiries, appointments, status updates, and admin actions.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          value={activityType}
          onChange={(e) => setActivityType(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
        >
          <option value="">All Activity Types</option>
          <option value="NEW_ENQUIRY_RECEIVED">New Enquiry Received</option>
          <option value="NEW_APPOINTMENT_BOOKED">New Appointment Booked</option>
          <option value="APPOINTMENT_CONFIRMED">Appointment Confirmed</option>
          <option value="APPOINTMENT_RESCHEDULED">Appointment Rescheduled</option>
          <option value="APPOINTMENT_CANCELLED">Appointment Cancelled</option>
          <option value="ENQUIRY_STATUS_UPDATED">Enquiry Status Updated</option>
          <option value="ENQUIRY_CONVERTED">Enquiry Converted</option>
          <option value="ADMIN_NOTES_ADDED">Admin Notes Added</option>
        </select>

        <select
          value={performedById}
          onChange={(e) => setPerformedById(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
        >
          <option value="">All Admins</option>
          {(stats?.admins || []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          value={datePreset}
          onChange={(e) => setDatePreset(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
        >
          <option value="">All Dates</option>
          <option value="TODAY">Today</option>
          <option value="LAST_7_DAYS">Last 7 Days</option>
          <option value="THIS_MONTH">This Month</option>
        </select>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] text-[#28328C]">
              <tr>
                <th className="p-3 font-bold">Activity ID</th>
                <th className="p-3 font-bold">Activity Type</th>
                <th className="p-3 font-bold">Related Record</th>
                <th className="p-3 font-bold">Description</th>
                <th className="p-3 font-bold">Performed By</th>
                <th className="p-3 font-bold">Timestamp (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No activity logs yet.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3 font-mono text-[11px] text-slate-500">{l.id.slice(0, 10)}…</td>
                    <td className="p-3">
                      <Badge variant="outline">{l.activityType}</Badge>
                    </td>
                    <td className="p-3 font-mono text-[11px]">
                      {l.enquiry.customerName} ({l.enquiryId.slice(0, 8)}…)
                    </td>
                    <td className="p-3 text-slate-700">{l.description}</td>
                    <td className="p-3 font-semibold text-[#28328C]">{l.performedByName}</td>
                    <td className="p-3 text-slate-600">{formatTimestampIST(l.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function ReportsAnalyticsPanel({ stats }: { stats: StatsData | null }) {
  const [data, setData] = useState<ReportsData | null>(null);
  const [datePreset, setDatePreset] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [clinicName, setClinicName] = useState("");

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (datePreset) p.set("datePreset", datePreset);
    if (categoryId) p.set("categoryId", categoryId);
    if (doctorName) p.set("doctorName", doctorName);
    if (clinicName) p.set("clinicName", clinicName);
    const res = await fetch(`/api/admin/reports?${p.toString()}`);
    if (res.ok) setData(await res.json());
  }, [datePreset, categoryId, doctorName, clinicName]);

  useEffect(() => {
    load();
  }, [load]);

  function exportReportCsv() {
    const p = new URLSearchParams();
    if (datePreset) p.set("datePreset", datePreset);
    if (categoryId) p.set("categoryId", categoryId);
    if (doctorName) p.set("doctorName", doctorName);
    if (clinicName) p.set("clinicName", clinicName);
    p.set("format", "csv");
    window.location.href = `/api/admin/reports?${p.toString()}`;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#28328C]">
            <BarChart3 className="h-5 w-5 text-[#14BEF0]" />
            Reports &amp; Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Real-time trends, top healthcare providers, conversion &amp; cancellation metrics.
          </p>
        </div>
        <Button size="sm" onClick={exportReportCsv}>
          <Download className="h-4 w-4" />
          Export Report CSV
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <select
          value={datePreset}
          onChange={(e) => setDatePreset(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
        >
          <option value="">All Time</option>
          <option value="TODAY">Today</option>
          <option value="LAST_7_DAYS">Last 7 Days</option>
          <option value="LAST_30_DAYS">Last 30 Days</option>
          <option value="THIS_MONTH">This Month</option>
        </select>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
        >
          <option value="">All Categories</option>
          {(stats?.categories || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <Input
          placeholder="Filter by Doctor"
          value={doctorName}
          onChange={(e) => setDoctorName(e.target.value)}
          className="h-9 text-xs"
        />
        <Input
          placeholder="Filter by Clinic"
          value={clinicName}
          onChange={(e) => setClinicName(e.target.value)}
          className="h-9 text-xs"
        />
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-slate-500">Enquiry-to-Appt Conversion</p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                  {data.summary.conversionRate}%
                </p>
                <p className="text-[11px] text-slate-400">
                  {data.summary.convertedCount} of {data.summary.totalEnquiries} enquiries
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-slate-500">Appointment Cancellation Rate</p>
                <p className="mt-1 text-2xl font-extrabold text-red-600">
                  {data.summary.cancellationRate}%
                </p>
                <p className="text-[11px] text-slate-400">
                  {data.summary.cancelledCount} of {data.summary.totalAppointments} appointments
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-slate-500">Total Enquiries</p>
                <p className="mt-1 text-2xl font-extrabold text-[#28328C]">
                  {data.summary.totalEnquiries}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-slate-500">Total Appointments</p>
                <p className="mt-1 text-2xl font-extrabold text-[#14BEF0]">
                  {data.summary.totalAppointments}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[
              { title: "Top Doctors by Volume", rows: data.topDoctors },
              { title: "Top Clinics by Volume", rows: data.topClinics },
              { title: "Most Active Locations", rows: data.activeLocations },
              { title: "Enquiries by Category", rows: data.enquiriesByCategory },
              { title: "Appointments by Category", rows: data.appointmentsByCategory },
              { title: "Daily Appointments Trend", rows: data.dailyAppointments },
            ].map((block) => (
              <Card key={block.title}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-[#28328C]">{block.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {block.rows.length === 0 ? (
                    <p className="text-slate-400">No data</p>
                  ) : (
                    block.rows.map((r) => (
                      <div key={r.label} className="space-y-1">
                        <div className="flex justify-between">
                          <span className="font-medium text-slate-700 truncate max-w-[75%]">
                            {r.label}
                          </span>
                          <span className="font-bold text-[#28328C]">{r.count}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#F5F7FA] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#14BEF0]"
                            style={{
                              width: `${Math.min(100, Math.max(8, (r.count / (block.rows[0]?.count || 1)) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
