"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUpDown,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BIHAR_DISTRICTS } from "@/lib/utils";
import {
  AppointmentScheduleModal,
  ScheduleHourItem,
} from "@/components/appointment-schedule-modal";
import { EditProfileModal } from "@/components/edit-profile-modal";

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface DoctorItem {
  id: string;
  name: string;
  specialization: string;
  qualification: string;
  experienceYears?: number;
  registrationNumber?: string | null;
  consultationFee: number | null;
  isVerified: boolean;
}

export interface AdminBusinessRow {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  phone: string;
  email: string | null;
  addressLine1: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "INACTIVE";
  isVerified: boolean;
  isFeatured: boolean;
  isSponsored: boolean;
  registeredAt: string;
  submittedAt: string;
  approvedAt: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  deletedAt: string | null;
  deletedByName: string | null;
  updatedAt: string;
  category: { id: string; name: string; slug: string };
  location: {
    id: string;
    city: string;
    locality: string;
    state: string;
    pinCode: string;
  };
  owner: {
    id: string;
    companyName?: string | null;
    user: { id: string; name: string | null; email: string; phone: string | null };
  };
  doctors: DoctorItem[];
  _count: {
    services: number;
    branches: number;
    enquiries: number;
    reviews: number;
  };
}

interface BusinessActivityItem {
  id: string;
  actionType: string;
  previousStatus: string | null;
  newStatus: string | null;
  description: string;
  actorId: string | null;
  actorName: string;
  createdAt: string;
}

interface BusinessDetail extends AdminBusinessRow {
  description: string;
  whatsappNumber: string | null;
  website: string | null;
  consultationFeeMin: number | null;
  consultationFeeMax: number | null;
  hours?: ScheduleHourItem[];
  blockedDates?: string[] | null;
  socialLinks?: Record<string, unknown> | null;
  services: { id: string; name: string; priceMin: number | null }[];
  branches: {
    id: string;
    branchName: string;
    phone: string;
    address: string;
    location: { city: string; locality: string };
  }[];
  verificationRequests: {
    id: string;
    documentType: string;
    documentNumber: string;
    documentUrl: string | null;
    status: string;
    createdAt: string;
  }[];
  activities: BusinessActivityItem[];
}

interface SummaryStats {
  totalListings: number;
  newToday: number;
  pendingApproval: number;
  approvedListings: number;
  rejectedListings: number;
  suspendedListings: number;
  inactiveListings: number;
  deletedListings: number;
  listingsThisMonth: number;
}

interface AnalyticsData {
  dailyRegistrations: { date: string; count: number }[];
  approvalTrends: { date: string; count: number }[];
  monthlyRegistrations: { month: string; count: number }[];
  categoryWise: { name: string; count: number }[];
  districtWise: { name: string; count: number }[];
  averageApprovalHours: number;
}

function formatIST(dateStr: string | null | undefined): string {
  if (!dateStr) return "Pending";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "Pending";
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("day")}-${get("month")}-${get("year")}, ${get("hour")}:${get("minute")}:${get("second")} ${get("dayPeriod").toUpperCase()}`;
}

function statusBadgeVariant(status: string) {
  switch (status) {
    case "APPROVED":
      return "success" as const;
    case "PENDING":
      return "warning" as const;
    case "REJECTED":
    case "SUSPENDED":
      return "destructive" as const;
    default:
      return "outline" as const;
  }
}

export function AdminBusinessesModule({
  onToast,
  refreshTrigger = 0,
  onListingDetailAction,
}: {
  onToast: (msg: string) => void;
  refreshTrigger?: number;
  onListingDetailAction?: (
    businessId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => Promise<void>;
}) {
  const [view, setView] = useState<"active" | "deleted">("active");
  const [showAnalytics, setShowAnalytics] = useState(false);

  // Filter draft state
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [district, setDistrict] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [dateField, setDateField] = useState<"registeredAt" | "approvedAt" | "updatedAt">(
    "registeredAt"
  );
  const [datePreset, setDatePreset] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Applied filters
  const [applied, setApplied] = useState({
    q: "",
    categoryId: "ALL",
    district: "ALL",
    status: "ALL",
    dateField: "registeredAt" as "registeredAt" | "approvedAt" | "updatedAt",
    datePreset: "",
    fromDate: "",
    toDate: "",
  });

  const [sortBy, setSortBy] = useState("registeredAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const limit = 20;

  const [loading, setLoading] = useState(true);
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [summary, setSummary] = useState<SummaryStats>({
    totalListings: 0,
    newToday: 0,
    pendingApproval: 0,
    approvedListings: 0,
    rejectedListings: 0,
    suspendedListings: 0,
    inactiveListings: 0,
    deletedListings: 0,
    listingsThisMonth: 0,
  });
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailBusiness, setDetailBusiness] = useState<BusinessDetail | null>(null);
  const [scheduleBusiness, setScheduleBusiness] = useState<BusinessDetail | null>(null);
  const [editProfileBusiness, setEditProfileBusiness] = useState<BusinessDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    mode: "single" | "bulk" | "permanent";
    id?: string;
    name?: string;
  } | null>(null);

  const buildQueryParams = useCallback(
    (override?: { ids?: string[] }) => {
      const sp = new URLSearchParams();
      sp.set("view", view);
      sp.set("page", String(page));
      sp.set("limit", String(limit));
      sp.set("sortBy", sortBy);
      sp.set("sortOrder", sortOrder);
      if (applied.q) sp.set("q", applied.q);
      if (applied.categoryId !== "ALL") sp.set("categoryId", applied.categoryId);
      if (applied.district !== "ALL") sp.set("district", applied.district);
      if (applied.status !== "ALL") sp.set("status", applied.status);
      if (applied.datePreset || applied.fromDate || applied.toDate) {
        sp.set("dateField", applied.dateField);
        if (applied.datePreset) sp.set("datePreset", applied.datePreset);
        if (applied.fromDate) sp.set("from", applied.fromDate);
        if (applied.toDate) sp.set("to", applied.toDate);
      }
      if (override?.ids && override.ids.length > 0) {
        sp.set("ids", override.ids.join(","));
      }
      return sp;
    },
    [view, page, sortBy, sortOrder, applied]
  );

  const fetchBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const sp = buildQueryParams();
      sp.set("includeAnalytics", showAnalytics ? "true" : "false");
      const res = await fetch(`/api/admin/businesses?${sp.toString()}`);
      const contentType = res.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await res.json()
        : { error: `Server returned HTTP ${res.status}` };
      if (!res.ok) {
        onToast(data.error || "Failed to load business listings");
      } else {
        setBusinesses(data.businesses || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        if (data.categories) setCategories(data.categories);
        if (data.summary) setSummary(data.summary);
        if (data.analytics) setAnalytics(data.analytics);
      }
    } catch {
      onToast("Network error loading business listings");
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, showAnalytics, onToast]);

  useEffect(() => {
    fetchBusinesses();
  }, [fetchBusinesses, refreshTrigger]);

  function applyFilters(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setPage(1);
    setSelectedIds([]);
    setApplied({
      q,
      categoryId,
      district,
      status,
      dateField,
      datePreset,
      fromDate,
      toDate,
    });
  }

  function resetFilters() {
    setQ("");
    setCategoryId("ALL");
    setDistrict("ALL");
    setStatus("ALL");
    setDateField("registeredAt");
    setDatePreset("");
    setFromDate("");
    setToDate("");
    setPage(1);
    setSelectedIds([]);
    setApplied({
      q: "",
      categoryId: "ALL",
      district: "ALL",
      status: "ALL",
      dateField: "registeredAt",
      datePreset: "",
      fromDate: "",
      toDate: "",
    });
  }

  function toggleSort(col: string) {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortOrder("desc");
    }
  }

  function toggleSelectAll(checked: boolean) {
    if (checked) {
      setSelectedIds(businesses.map((b) => b.id));
    } else {
      setSelectedIds([]);
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function openDetail(id: string) {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/admin/businesses/${id}`);
      const data = await res.json();
      if (res.ok && data.business) {
        setDetailBusiness(data.business);
      } else {
        onToast(data.error || "Failed to load listing details");
      }
    } finally {
      setLoadingDetail(false);
    }
  }

  async function patchBusiness(
    id: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    const res = await fetch(`/api/admin/businesses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || "Action failed");
      return;
    }
    onToast(successMsg);
    await fetchBusinesses();
    if (detailBusiness?.id === id) {
      await openDetail(id);
    }
  }

  async function runBulkAction(
    action: "SOFT_DELETE" | "APPROVE" | "REJECT" | "SUSPEND" | "RESTORE"
  ) {
    if (selectedIds.length === 0) return;
    const res = await fetch("/api/admin/businesses/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedIds, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || "Bulk action failed");
      return;
    }
    onToast(`${data.updatedCount} listing(s) updated (${action}).`);
    setSelectedIds([]);
    setConfirmDeleteTarget(null);
    await fetchBusinesses();
  }

  async function executeConfirmedDelete() {
    if (!confirmDeleteTarget) return;
    if (confirmDeleteTarget.mode === "bulk") {
      await runBulkAction("SOFT_DELETE");
      return;
    }
    if (confirmDeleteTarget.mode === "single" && confirmDeleteTarget.id) {
      const res = await fetch(`/api/admin/businesses/${confirmDeleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Failed to delete listing");
      } else {
        onToast("Listing moved to Deleted Listings.");
        if (detailBusiness?.id === confirmDeleteTarget.id) {
          setDetailBusiness(null);
        }
        await fetchBusinesses();
      }
    }
    if (confirmDeleteTarget.mode === "permanent" && confirmDeleteTarget.id) {
      const res = await fetch(
        `/api/admin/businesses/${confirmDeleteTarget.id}?permanent=true`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Permanent deletion failed");
      } else {
        onToast("Listing permanently deleted.");
        if (detailBusiness?.id === confirmDeleteTarget.id) {
          setDetailBusiness(null);
        }
        await fetchBusinesses();
      }
    }
    setConfirmDeleteTarget(null);
  }

  function handleExport(format: "csv" | "xlsx") {
    const sp = buildQueryParams({
      ids: selectedIds.length > 0 ? selectedIds : undefined,
    });
    sp.set("format", format);
    window.open(`/api/admin/businesses/export?${sp.toString()}`, "_blank");
  }

  return (
    <div className="space-y-5">
      {/* 1. Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: "Total Listings", val: summary.totalListings, cls: "text-[#28328C]" },
          { label: "New Today", val: summary.newToday, cls: "text-[#14BEF0]" },
          { label: "Pending Approval", val: summary.pendingApproval, cls: "text-amber-600" },
          { label: "Approved", val: summary.approvedListings, cls: "text-emerald-600" },
          { label: "Rejected", val: summary.rejectedListings, cls: "text-rose-600" },
          { label: "Suspended", val: summary.suspendedListings, cls: "text-orange-600" },
          { label: "Deleted", val: summary.deletedListings, cls: "text-slate-600" },
          { label: "This Month", val: summary.listingsThisMonth, cls: "text-indigo-700" },
        ].map((card) => (
          <Card key={card.label} className="border-slate-200 bg-white">
            <CardContent className="p-3">
              <p className="text-[11px] font-medium text-slate-500">{card.label}</p>
              <p className={`mt-1 text-xl font-bold ${card.cls}`}>{card.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* View & Analytics Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={view === "active" ? "default" : "outline"}
            onClick={() => {
              setView("active");
              setPage(1);
              setSelectedIds([]);
            }}
          >
            Active Listings ({summary.totalListings})
          </Button>
          <Button
            size="sm"
            variant={view === "deleted" ? "destructive" : "outline"}
            onClick={() => {
              setView("deleted");
              setPage(1);
              setSelectedIds([]);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Deleted Listings ({summary.deletedListings})
          </Button>
          <Button
            size="sm"
            variant={showAnalytics ? "teal" : "outline"}
            onClick={() => setShowAnalytics((v) => !v)}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            {showAnalytics ? "Hide Analytics" : "Show Analytics"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => handleExport("csv")}>
            <Download className="h-3.5 w-3.5" />
            {selectedIds.length > 0 ? `Export CSV (${selectedIds.length})` : "Export CSV"}
          </Button>
          <Button size="sm" variant="teal" onClick={() => handleExport("xlsx")}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {selectedIds.length > 0
              ? `Export Excel (${selectedIds.length})`
              : "Export Excel (.xlsx)"}
          </Button>
        </div>
      </div>

      {/* 2. Analytics Panel */}
      {showAnalytics && analytics && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-[#28328C]">
                Daily Registrations (Last 14 Days)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-end gap-1 h-24 pt-2">
                {analytics.dailyRegistrations.map((d) => {
                  const max = Math.max(
                    1,
                    ...analytics.dailyRegistrations.map((x) => x.count)
                  );
                  const pct = Math.max(8, Math.round((d.count / max) * 100));
                  return (
                    <div
                      key={d.date}
                      title={`${d.date}: ${d.count} registrations`}
                      className="flex-1 flex flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[9px] font-semibold text-slate-600">
                        {d.count > 0 ? d.count : ""}
                      </span>
                      <div
                        className="w-full rounded-t bg-[#14BEF0]"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500">
                Avg. Approval Time:{" "}
                <strong className="text-[#28328C]">
                  {analytics.averageApprovalHours} hrs
                </strong>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-[#28328C]">
                Category-wise Listings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs">
              {analytics.categoryWise.map((c) => (
                <div key={c.name} className="flex items-center justify-between">
                  <span className="truncate text-slate-700">{c.name}</span>
                  <Badge variant="outline">{c.count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-[#28328C]">
                District-wise Listings & Approvals
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs">
              {analytics.districtWise.map((d) => (
                <div key={d.name} className="flex items-center justify-between">
                  <span className="truncate text-slate-700">{d.name}</span>
                  <Badge variant="teal">{d.count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* 3. Advanced Search & Filter Panel */}
      <Card>
        <CardContent className="pt-4">
          <form onSubmit={applyFilters} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search doctor, clinic, hospital, ID, phone, email, city..."
                  className="pl-9"
                />
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">All Bihar Districts</option>
                {BIHAR_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <select
                value={dateField}
                onChange={(e) =>
                  setDateField(
                    e.target.value as "registeredAt" | "approvedAt" | "updatedAt"
                  )
                }
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="registeredAt">Filter by: Registration Date</option>
                <option value="approvedAt">Filter by: Approval Date</option>
                <option value="updatedAt">Filter by: Last Updated Date</option>
              </select>

              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Any Date Range</option>
                <option value="TODAY">Today</option>
                <option value="YESTERDAY">Yesterday</option>
                <option value="LAST_7_DAYS">Last 7 Days</option>
                <option value="LAST_30_DAYS">Last 30 Days</option>
                <option value="THIS_MONTH">This Month</option>
                <option value="PREVIOUS_MONTH">Previous Month</option>
                <option value="CUSTOM">Custom Range</option>
              </select>

              <Input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  if (!datePreset) setDatePreset("CUSTOM");
                }}
                placeholder="From"
              />
              <Input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  if (!datePreset) setDatePreset("CUSTOM");
                }}
                placeholder="To"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-xs font-medium text-slate-600">
                Showing <strong>{businesses.length}</strong> of{" "}
                <strong className="text-[#28328C]">{total}</strong> matching listings (IST)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" variant="default">
                  <Filter className="h-3.5 w-3.5" />
                  Apply Filters
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                  Reset Filters
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
                  Clear All
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#14BEF0] bg-sky-50 px-4 py-2.5 text-sm">
          <span className="font-semibold text-[#28328C]">
            {selectedIds.length} listing(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {view === "active" ? (
              <>
                <Button
                  size="sm"
                  variant="teal"
                  onClick={() => runBulkAction("APPROVE")}
                >
                  Approve Selected
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => runBulkAction("SUSPEND")}
                >
                  Suspend Selected
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setConfirmDeleteTarget({ mode: "bulk" })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Selected
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="teal"
                onClick={() => runBulkAction("RESTORE")}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Selected (Super Admin)
              </Button>
            )}
          </div>
        </div>
      )}

      {/* 4. Business Listings Data Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-[#F5F7FA] text-slate-600">
                <tr>
                  <th className="p-3">
                    <input
                      type="checkbox"
                      checked={
                        businesses.length > 0 &&
                        selectedIds.length === businesses.length
                      }
                      onChange={(e) => toggleSelectAll(e.target.checked)}
                    />
                  </th>
                  <th className="p-3 font-semibold">Listing ID</th>
                  <th className="p-3 font-semibold">Doctor Name</th>
                  <th className="p-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-[#28328C]"
                    >
                      Clinic / Hospital / Health Center <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="p-3 font-semibold">Category & Specialization</th>
                  <th className="p-3 font-semibold">Contact & Email</th>
                  <th className="p-3 font-semibold">City / District</th>
                  <th className="p-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("registeredAt")}
                      className="inline-flex items-center gap-1 hover:text-[#28328C]"
                    >
                      Registration Date (IST) <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="p-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("approvedAt")}
                      className="inline-flex items-center gap-1 hover:text-[#28328C]"
                    >
                      Approval Date (IST) <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="p-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-[#28328C]"
                    >
                      Status <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="p-3 font-semibold">Approved By</th>
                  <th className="p-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-slate-500">
                      Loading business listings...
                    </td>
                  </tr>
                ) : businesses.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-slate-500">
                      No business listings match the current filters.
                    </td>
                  </tr>
                ) : (
                  businesses.map((b) => {
                    const doctorNames =
                      b.doctors.length > 0
                        ? b.doctors.map((d) => d.name).join(", ")
                        : b.owner?.user?.name || (b.businessType === "DOCTOR" ? b.name : "—");
                    const facilityName =
                      b.owner?.companyName && b.owner.companyName !== doctorNames
                        ? b.owner.companyName
                        : b.businessType === "DOCTOR" && b.name === doctorNames
                          ? "Independent Practice"
                          : b.name;
                    const specs =
                      b.doctors.length > 0
                        ? Array.from(
                            new Set(b.doctors.map((d) => d.specialization))
                          ).join(", ")
                        : b.category.name;

                    return (
                      <tr key={b.id} className="hover:bg-slate-50/80">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(b.id)}
                            onChange={() => toggleSelectOne(b.id)}
                          />
                        </td>
                        <td className="p-3 font-mono text-[11px] text-slate-500">
                          <button
                            type="button"
                            onClick={() => openDetail(b.id)}
                            className="hover:text-[#14BEF0] hover:underline"
                          >
                            {b.id.slice(0, 10)}…
                          </button>
                        </td>
                        <td className="p-3 font-medium text-slate-800">{doctorNames}</td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => openDetail(b.id)}
                            className="text-left font-semibold text-[#28328C] hover:text-[#14BEF0] hover:underline"
                          >
                            {facilityName}
                          </button>
                          <div className="text-[10px] uppercase tracking-wide text-slate-400">
                            {b.businessType.replace(/_/g, " ")}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {b.isVerified && (
                              <Badge variant="success" className="text-[10px]">
                                Verified
                              </Badge>
                            )}
                            {b.isFeatured && (
                              <Badge variant="default" className="text-[10px]">
                                Featured
                              </Badge>
                            )}
                            {b.isSponsored && (
                              <Badge variant="warning" className="text-[10px]">
                                Sponsored
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          <Badge variant="teal">{b.category.name}</Badge>
                          <div className="mt-1 text-[11px] text-slate-500">{specs}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-800">{b.phone}</div>
                          <div className="text-[11px] text-slate-500">
                            {b.email || b.owner.user.email}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-800">
                            {b.location.city}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {b.location.locality} ({b.location.pinCode})
                          </div>
                        </td>
                        <td className="p-3 whitespace-nowrap text-slate-700">
                          {formatIST(b.registeredAt)}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {b.approvedAt ? (
                            <span className="text-emerald-700 font-medium">
                              {formatIST(b.approvedAt)}
                            </span>
                          ) : (
                            <Badge variant="warning">Pending</Badge>
                          )}
                        </td>
                        <td className="p-3">
                          <Badge variant={statusBadgeVariant(b.status)}>
                            {b.status}
                          </Badge>
                        </td>
                        <td className="p-3 text-slate-700">
                          {b.approvedByName || (b.approvedAt ? "Admin" : "Pending")}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              title="View Details & History"
                              onClick={() => openDetail(b.id)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {view === "active" ? (
                              <>
                                {b.status !== "APPROVED" && (
                                  <Button
                                    size="sm"
                                    variant="teal"
                                    onClick={() =>
                                      patchBusiness(
                                        b.id,
                                        { status: "APPROVED" },
                                        "Listing approved!"
                                      )
                                    }
                                  >
                                    Approve
                                  </Button>
                                )}
                                {b.status === "PENDING" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      patchBusiness(
                                        b.id,
                                        { status: "REJECTED" },
                                        "Listing rejected"
                                      )
                                    }
                                  >
                                    Reject
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-rose-600 hover:text-rose-700"
                                  title="Delete Listing"
                                  onClick={() =>
                                    setConfirmDeleteTarget({
                                      mode: "single",
                                      id: b.id,
                                      name: b.name,
                                    })
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  variant="teal"
                                  onClick={() =>
                                    patchBusiness(
                                      b.id,
                                      { action: "RESTORE" },
                                      "Listing restored!"
                                    )
                                  }
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Restore
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() =>
                                    setConfirmDeleteTarget({
                                      mode: "permanent",
                                      id: b.id,
                                      name: b.name,
                                    })
                                  }
                                >
                                  Permanent Delete
                                </Button>
                              </>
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
              <span className="text-slate-500">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Confirmation Dialog */}
      {confirmDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="text-base text-rose-700">
                {confirmDeleteTarget.mode === "permanent"
                  ? "Confirm Permanent Deletion"
                  : confirmDeleteTarget.mode === "bulk"
                    ? `Delete ${selectedIds.length} Selected Listings?`
                    : `Delete "${confirmDeleteTarget.name}"?`}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600">
              {confirmDeleteTarget.mode === "permanent" ? (
                <p>
                  This will permanently remove the listing from the database (Super Admin
                  only). This action cannot be undone.
                </p>
              ) : (
                <p>
                  This uses <strong>soft deletion</strong>: the listing will be hidden
                  from public search and active admin views, while preserving all
                  historical enquiries, appointments, and audit records. Super Admins
                  can restore it later from Deleted Listings.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmDeleteTarget(null)}
                >
                  Cancel
                </Button>
                <Button size="sm" variant="destructive" onClick={executeConfirmedDelete}>
                  Confirm Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Detailed Listing + Approval History Drawer */}
      {(detailBusiness || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#28328C]">
                  {loadingDetail ? "Loading Listing..." : detailBusiness?.name}
                </h2>
                {detailBusiness && (
                  <p className="text-xs font-mono text-slate-500">
                    ID: {detailBusiness.id}
                  </p>
                )}
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDetailBusiness(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {detailBusiness && (
              <div className="mt-5 space-y-6 text-sm">
                {/* Registration & Approval Timestamps */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#14BEF0]" />
                      Registration Timestamp (IST)
                    </p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {formatIST(detailBusiness.registeredAt)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Submitted: {formatIST(detailBusiness.submittedAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Approval Timestamp (IST)
                    </p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {detailBusiness.approvedAt
                        ? formatIST(detailBusiness.approvedAt)
                        : "Pending"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Approved By: {detailBusiness.approvedByName || "Pending"}
                    </p>
                  </div>
                </div>

                {/* Quick Admin Controls */}
                <div className="flex flex-wrap gap-2">
                  {detailBusiness.status !== "APPROVED" && (
                    <Button
                      size="sm"
                      variant="teal"
                      onClick={() =>
                        patchBusiness(
                          detailBusiness.id,
                          { status: "APPROVED" },
                          "Listing approved!"
                        )
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                  )}
                  {detailBusiness.status !== "REJECTED" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        patchBusiness(
                          detailBusiness.id,
                          { status: "REJECTED" },
                          "Listing rejected"
                        )
                      }
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  )}
                  {detailBusiness.status === "APPROVED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        patchBusiness(
                          detailBusiness.id,
                          { status: "SUSPENDED" },
                          "Listing suspended"
                        )
                      }
                    >
                      Suspend
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      patchBusiness(
                        detailBusiness.id,
                        { isVerified: !detailBusiness.isVerified },
                        "Verification toggled"
                      )
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {detailBusiness.isVerified ? "Unverify" : "Verify Credentials"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      patchBusiness(
                        detailBusiness.id,
                        { isFeatured: !detailBusiness.isFeatured },
                        "Featured toggled"
                      )
                    }
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {detailBusiness.isFeatured ? "Unfeature" : "Feature"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditProfileBusiness(detailBusiness)}
                  >
                    Edit Profile &amp; Address
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setScheduleBusiness(detailBusiness)}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Set Appointment Days, Dates &amp; Times
                  </Button>
                  {onListingDetailAction && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const email = window.prompt(
                            "Assign Doctor Login Email:",
                            detailBusiness.owner.user.email
                          );
                          if (email && email.includes("@")) {
                            patchBusiness(
                              detailBusiness.id,
                              { assignDoctorEmail: email },
                              `Listing assigned to ${email}`
                            );
                          }
                        }}
                      >
                        Assign Doctor Email
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const name = window.prompt("Doctor Name:");
                          const spec = window.prompt("Specialization:");
                          const qual = window.prompt("Qualification (e.g. MBBS, BDS, MD):");
                          const expStr = window.prompt("Experience (Years):", "0");
                          const feeStr = window.prompt("Consultation Fee (₹, optional):", "");
                          if (name && spec && qual) {
                            onListingDetailAction(
                              detailBusiness.id,
                              {
                                action: "ADD_DOCTOR",
                                name,
                                specialization: spec,
                                qualification: qual,
                                experienceYears: Number(expStr || 0),
                                consultationFee: feeStr ? Number(feeStr) : null,
                              },
                              "Doctor added!"
                            ).then(() => openDetail(detailBusiness.id));
                          }
                        }}
                      >
                        + Add Doctor
                      </Button>
                    </>
                  )}
                </div>

                {/* Business Info */}
                <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-[#28328C]">Business Information</h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Category:</span>{" "}
                      <strong>{detailBusiness.category.name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Type:</span>{" "}
                      <strong>{detailBusiness.businessType}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Phone:</span>{" "}
                      <strong>{detailBusiness.phone}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Email:</span>{" "}
                      <strong>
                        {detailBusiness.email || detailBusiness.owner.user.email}
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500">Address:</span>{" "}
                      <strong>
                        {detailBusiness.addressLine1}, {detailBusiness.location.locality},{" "}
                        {detailBusiness.location.city} ({detailBusiness.location.pinCode})
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500">Stats:</span>{" "}
                      <strong>
                        {detailBusiness._count.enquiries} enquiries •{" "}
                        {detailBusiness._count.reviews} reviews •{" "}
                        {detailBusiness.doctors.length} doctors •{" "}
                        {detailBusiness.services.length} services
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Doctors & Specialists */}
                <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-[#28328C]">
                    Doctors & Specialists ({detailBusiness.doctors.length})
                  </h3>
                  {detailBusiness.doctors.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No doctors added yet. Use &ldquo;+ Add Doctor&rdquo; above.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detailBusiness.doctors.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#28328C]">
                              {doc.name}{" "}
                              <span className="font-normal text-slate-500">
                                ({doc.qualification} • {doc.specialization})
                              </span>
                            </p>
                            <p className="text-slate-600">
                              {doc.experienceYears ?? 0} yrs exp.
                              {doc.consultationFee ? ` • Fee: ₹${doc.consultationFee}` : ""}
                              {doc.registrationNumber ? ` • Reg: ${doc.registrationNumber}` : ""}
                            </p>
                          </div>
                          {onListingDetailAction && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const name = window.prompt("Doctor Name:", doc.name);
                                if (!name) return;
                                const spec = window.prompt("Specialization:", doc.specialization);
                                if (!spec) return;
                                const qual = window.prompt("Qualification (e.g. MBBS, BDS, MD):", doc.qualification);
                                if (!qual) return;
                                const expStr = window.prompt(
                                  "Experience (Years):",
                                  String(doc.experienceYears ?? 0)
                                );
                                if (expStr === null) return;
                                const regNo = window.prompt(
                                  "Registration Number (optional):",
                                  doc.registrationNumber || ""
                                );
                                const feeStr = window.prompt(
                                  "Consultation Fee (₹, optional):",
                                  doc.consultationFee != null ? String(doc.consultationFee) : ""
                                );
                                onListingDetailAction(
                                  detailBusiness.id,
                                  {
                                    action: "UPDATE_DOCTOR",
                                    doctorId: doc.id,
                                    name,
                                    specialization: spec,
                                    qualification: qual,
                                    experienceYears: Number(expStr || 0),
                                    registrationNumber: regNo || "",
                                    consultationFee: feeStr ? Number(feeStr) : null,
                                  },
                                  "Doctor updated!"
                                ).then(() => openDetail(detailBusiness.id));
                              }}
                            >
                              Edit
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Activity & Approval History Timeline */}
                <div className="space-y-3">
                  <h3 className="font-semibold text-[#28328C] flex items-center gap-1.5">
                    <History className="h-4 w-4 text-[#14BEF0]" />
                    Approval & Activity Timeline
                  </h3>
                  {detailBusiness.activities.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No recorded activity events yet.
                    </p>
                  ) : (
                    <div className="space-y-2 border-l-2 border-[#14BEF0] pl-4">
                      {detailBusiness.activities.map((act) => (
                        <div
                          key={act.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline">{act.actionType}</Badge>
                            <span className="text-[11px] text-slate-500">
                              {formatIST(act.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-slate-800">{act.description}</p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            By: <strong>{act.actorName}</strong>
                            {act.previousStatus && act.newStatus
                              ? ` • ${act.previousStatus} → ${act.newStatus}`
                              : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {editProfileBusiness && (
        <EditProfileModal
          business={editProfileBusiness}
          onClose={() => setEditProfileBusiness(null)}
          onSaved={(msg) => {
            onToast(msg);
            fetchBusinesses();
            if (detailBusiness?.id === editProfileBusiness.id) {
              openDetail(editProfileBusiness.id);
            }
          }}
        />
      )}

      {scheduleBusiness && (
        <AppointmentScheduleModal
          businessId={scheduleBusiness.id}
          businessName={scheduleBusiness.name}
          initialHours={scheduleBusiness.hours}
          initialBlockedDates={scheduleBusiness.blockedDates}
          initialSlotDuration={
            scheduleBusiness.socialLinks?.slotDurationMinutes
              ? Number(scheduleBusiness.socialLinks.slotDurationMinutes)
              : 15
          }
          onClose={() => setScheduleBusiness(null)}
          onSaved={(msg) => {
            onToast(msg);
            if (detailBusiness?.id === scheduleBusiness.id) {
              openDetail(scheduleBusiness.id);
            }
          }}
        />
      )}
    </div>
  );
}
