"use client";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  CheckCircle2,
  Plus,
  LayoutDashboard,
  MessageSquare,
  Calendar,
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  FileCheck,
  MapPin,
  Star,
  Users,
  Scale,
  Flag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR, BIHAR_DISTRICTS } from "@/lib/utils";
import { INDIA_STATES, INDIA_DISTRICTS_BY_STATE } from "@/lib/india-locations";
import {
  ActivityLogsPanel,
  AdminOverviewCards,
  EnquiriesAppointmentsManager,
  ReportsAnalyticsPanel,
} from "./admin-enquiries-module";
import { AdminBusinessesModule } from "./admin-businesses-module";
import { AdminUsersModule } from "./admin-users-module";
import { AdminComplianceModule } from "./admin-compliance-module";
import { AdminModerationModule } from "./admin-moderation-module";

interface AdminBusiness {
  id: string;
  name: string;
  slug: string;
  businessType: string;
  status: string;
  isVerified: boolean;
  isFeatured: boolean;
  isSponsored: boolean;
  listingTier: string;
  phone: string;
  description: string;
  consultationFeeMin: number | null;
  category: { name: string };
  location: { city: string; locality: string };
  owner: { user: { name: string; email: string } };
  doctors: { id: string; name: string; specialization: string }[];
  services: { id: string; name: string; priceMin: number | null }[];
  branches: { id: string; branchName: string }[];
}

interface AdminVerification {
  id: string;
  documentType: string;
  documentNumber: string;
  status: string;
  business: { name: string };
  submittedBy: { name: string; email: string };
}

interface AdminReview {
  id: string;
  rating: number;
  comment: string;
  status: string;
  reportCount: number;
  business: { name: string };
  user: { name: string };
}

interface AdminPayment {
  id: string;
  amountInr: number;
  purpose: string;
  status: string;
  razorpayOrderId: string;
  createdAt: string;
  user: { name: string };
  business: { name: string } | null;
}

interface AdminAuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { name: string; email: string } | null;
}

interface AdminEnquiry {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  enquiryType: string;
  message: string;
  preferredDate: string | null;
  status: string;
  createdAt: string;
  business: { name: string; phone: string };
}

interface PlatformConfigState {
  freePlanEnabled: boolean;
  premiumPlanEnabled: boolean;
  premiumRegistrationEnabled: boolean;
  paymentGatewayEnabled: boolean;
  premiumFeaturesEnabled: boolean;
  premiumPriceInr: number;
  currency: string;
}

interface FeatureFlagItem {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isEnabled: boolean;
}

interface SubscriptionHistoryItem {
  id: string;
  status: string;
  startDate: string;
  endDate: string;
  business: { name: string };
  plan: { name: string; priceInr: number; tier: string };
}

export function AdminDashboardClient() {
  const [tab, setTab] = useState<
    | "overview"
    | "enquiries"
    | "appointments"
    | "activity_logs"
    | "reports"
    | "listings"
    | "subscriptions"
    | "verifications"
    | "taxonomy"
    | "reviews"
    | "users"
    | "payments"
    | "compliance"
    | "moderation"
  >("overview");
  const [enqStats, setEnqStats] = useState<Parameters<typeof AdminOverviewCards>[0]["stats"]>(null);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [enquiryFilter, setEnquiryFilter] = useState<"ALL" | "APPOINTMENT" | "ENQUIRY" | "CALLBACK">("ALL");
  const [subConfig, setSubConfig] = useState<PlatformConfigState>({
    freePlanEnabled: true,
    premiumPlanEnabled: false,
    premiumRegistrationEnabled: false,
    paymentGatewayEnabled: false,
    premiumFeaturesEnabled: false,
    premiumPriceInr: 400,
    currency: "INR",
  });
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagItem[]>([]);
  const [subMetrics, setSubMetrics] = useState({ totalFreeUsers: 0, totalPremiumUsers: 0, mrrInr: 0, razorpayConfigured: false });
  const [subHistory, setSubHistory] = useState<SubscriptionHistoryItem[]>([]);
  const [priceInput, setPriceInput] = useState("400");
  const [verifications, setVerifications] = useState<AdminVerification[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [locations, setLocations] = useState<{ id: string; city: string; locality: string; pinCode: string }[]>([]);
  const [stats, setStats] = useState({ totalBusinesses: 0, pendingApprovals: 0, usersCount: 0, enquiriesCount: 0 });
  const [toast, setToast] = useState("");

  // Dynamic category & location creation
  const [catName, setCatName] = useState("");
  const [locState] = useState("Bihar");
  const [locCity, setLocCity] = useState<string>("Patna");
  const [locLocality, setLocLocality] = useState("");
  const [locPin, setLocPin] = useState("");

  // Admin Create Doctor / Business Listing Form
  const [showCreateBiz, setShowCreateBiz] = useState(false);
  const [bizRefreshTrigger, setBizRefreshTrigger] = useState(0);
  const [bizName, setBizName] = useState("");
  const [bizDoctorName, setBizDoctorName] = useState("");
  const [bizType, setBizType] = useState("DOCTOR");
  const [bizCatId, setBizCatId] = useState("");
  const [bizLocMode, setBizLocMode] = useState<"MANUAL" | "SAVED">("MANUAL");
  const [bizLocId, setBizLocId] = useState("");
  const [bizState, setBizState] = useState("Bihar");
  const [bizDistrict, setBizDistrict] = useState("Patna");
  const [bizCity, setBizCity] = useState<string>("");
  const [bizLocality, setBizLocality] = useState("");
  const [bizPinCode, setBizPinCode] = useState("");
  const [bizPhone, setBizPhone] = useState("");
  const [bizFeeMin, setBizFeeMin] = useState("500");
  const [bizAddress, setBizAddress] = useState("");
  const [bizMapsUrl, setBizMapsUrl] = useState("");
  const [bizDoctorEmail, setBizDoctorEmail] = useState("");
  const [bizDoctorPassword, setBizDoctorPassword] = useState("");
  const [bizDesc, setBizDesc] = useState("");
  const [bizAutoApprove, setBizAutoApprove] = useState(true);

  async function loadData() {
    const res = await fetch("/api/admin/overview");
    if (res.ok) {
      const data = await res.json();
      setBusinesses(data.businesses || []);
      setEnquiries(data.enquiries || []);
      setVerifications(data.verifications || []);
      setReviews(data.reviews || []);
      setPayments(data.payments || []);
      setAuditLogs(data.auditLogs || []);
      setCategories(data.categories || []);
      setLocations(data.locations || []);
      setStats(data.stats || {});
      if (data.categories?.[0]?.id && !bizCatId) setBizCatId(data.categories[0].id);
      if (data.locations?.[0]?.id && !bizLocId) setBizLocId(data.locations[0].id);
    }

    const [subRes, statsRes] = await Promise.all([
      fetch("/api/admin/subscriptions"),
      fetch("/api/admin/enquiries-stats"),
    ]);
    if (statsRes.ok) {
      setEnqStats(await statsRes.json());
    }
    if (subRes.ok) {
      const subData = await subRes.json();
      if (subData.config) {
        setSubConfig(subData.config);
        setPriceInput(String(subData.config.premiumPriceInr));
      }
      setFeatureFlags(subData.flags || []);
      if (subData.metrics) setSubMetrics(subData.metrics);
      setSubHistory(subData.subscriptions || []);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }

  async function updateBusiness(id: string, payload: Record<string, unknown>, msg: string) {
    const res = await fetch(`/api/admin/businesses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      notify(msg);
      loadData();
    }
  }

  async function handleAdminCreateBusiness(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/owner/businesses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: bizName,
        doctorName: bizDoctorName.trim() || undefined,
        categoryId: bizCatId,
        ...(bizLocMode === "MANUAL"
          ? {
              manualLocation: {
                state: bizState,
                city: bizCity.trim() || bizDistrict,
                locality: bizLocality,
                pinCode: bizPinCode,
              },
            }
          : { locationId: bizLocId }),
        businessType: bizType,
        phone: bizPhone,
        addressLine1: bizAddress,
        googleMapsUrl: bizMapsUrl || undefined,
        doctorAccountEmail: bizDoctorEmail || undefined,
        doctorAccountPassword: bizDoctorPassword || undefined,
        description: bizDesc,
        consultationFeeMin: Number(bizFeeMin || 0),
        autoApprove: bizAutoApprove,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Failed to create listing");
    } else {
      notify("Listing created successfully!");
      setShowCreateBiz(false);
      setBizRefreshTrigger((n) => n + 1);
      setBizName("");
      setBizDoctorName("");
      setBizDesc("");
      setBizAddress("");
      setBizMapsUrl("");
      setBizDoctorEmail("");
      setBizDoctorPassword("");
      setBizPhone("");
      setBizCity("Patna");
      setBizLocality("");
      setBizPinCode("");
      loadData();
    }
  }

  async function handleAdminListingDetailAction(
    businessId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    const res = await fetch(`/api/owner/businesses/${businessId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      notify(successMsg);
      loadData();
    } else {
      const d = await res.json();
      notify(d.error || "Action failed");
    }
  }

  async function moderateItem(id: string, type: "REVIEW" | "VERIFICATION", status: string) {
    const res = await fetch(`/api/admin/moderate/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, status }),
    });
    if (res.ok) {
      notify(`${type} updated to ${status}`);
      loadData();
    }
  }

  async function updateEnquiryStatus(id: string, status: string) {
    const res = await fetch(`/api/admin/enquiries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Enquiry updated to ${status}`);
      loadData();
    }
  }

  async function updateSubConfig(patch: Partial<PlatformConfigState>) {
    const res = await fetch("/api/admin/subscriptions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "UPDATE_CONFIG", ...patch }),
    });
    if (res.ok) {
      notify("Subscription settings updated!");
      loadData();
    }
  }

  async function toggleFeatureFlag(flagId: string, isEnabled: boolean) {
    const res = await fetch("/api/admin/subscriptions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "TOGGLE_FLAG", flagId, isEnabled }),
    });
    if (res.ok) {
      notify("Feature toggle updated!");
      loadData();
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: catName, isPopular: true }),
    });
    if (res.ok) {
      setCatName("");
      notify("Category created dynamically!");
      loadData();
    }
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state: locState, city: locCity, locality: locLocality, pinCode: locPin, isPopular: true }),
    });
    if (res.ok) {
      setLocCity("Patna"); setLocLocality(""); setLocPin("");
      notify("Bihar location added!");
      loadData();
    }
  }

  const sidebarItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "enquiries", label: `Enquiries (${enqStats?.enquiriesOverview.total ?? 0})`, icon: MessageSquare },
    { id: "appointments", label: `Appointments (${enqStats?.appointmentsOverview.total ?? 0})`, icon: Calendar },
    { id: "activity_logs", label: "Activity Logs", icon: Activity },
    { id: "reports", label: "Reports & Analytics", icon: BarChart3 },
    { id: "listings", label: `Business Listings (${businesses.length})`, icon: Building2 },
    { id: "subscriptions", label: "Subscriptions & Features", icon: CreditCard },
    { id: "verifications", label: `Verifications (${verifications.length})`, icon: FileCheck },
    { id: "taxonomy", label: "Categories & Locations", icon: MapPin },
    { id: "reviews", label: `Review Moderation (${reviews.length})`, icon: Star },
    { id: "users", label: "Users & Roles", icon: Users },
    { id: "payments", label: "Payments & Audit Logs", icon: ShieldCheck },
    { id: "compliance", label: "Privacy & Legal (DPDP)", icon: Scale },
    { id: "moderation", label: "Content Moderation & Reports", icon: Flag },
  ] as const;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Sidebar Navigation */}
        <aside className="w-full shrink-0 lg:w-64">
          <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs space-y-1">
            <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Dizcura Admin
            </p>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#28328C] text-white shadow-xs"
                      : "text-slate-700 hover:bg-[#F5F7FA]"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#14BEF0]" : "text-slate-400"}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <div className="min-w-0 flex-1 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-extrabold text-[#28328C]">
                <ShieldCheck className="h-6 w-6 text-[#14BEF0]" />
                Platform Admin Console
              </h1>
              <p className="text-sm text-slate-600">
                Monitor enquiries, 5-minute appointments, activity logs, analytics, and healthcare listings.
              </p>
            </div>
          </div>

          {toast && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {toast}
            </div>
          )}

          {tab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Total Listings</p><p className="mt-1 text-2xl font-extrabold">{stats.totalBusinesses}</p></CardContent></Card>
                <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Pending Approvals</p><p className="mt-1 text-2xl font-extrabold text-amber-600">{stats.pendingApprovals}</p></CardContent></Card>
                <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Registered Users</p><p className="mt-1 text-2xl font-extrabold">{stats.usersCount}</p></CardContent></Card>
                <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Total Enquiries &amp; Appts</p><p className="mt-1 text-2xl font-extrabold text-teal-700">{stats.enquiriesCount}</p></CardContent></Card>
              </div>
              <AdminOverviewCards
                stats={enqStats}
                onNavigate={(nextTab) => setTab(nextTab)}
              />
            </div>
          )}

          {tab === "enquiries" && (
            <EnquiriesAppointmentsManager
              mode="ENQUIRY"
              stats={enqStats}
              onNotify={notify}
              onStatsRefresh={loadData}
            />
          )}

          {tab === "appointments" && (
            <EnquiriesAppointmentsManager
              mode="APPOINTMENT"
              stats={enqStats}
              onNotify={notify}
              onStatsRefresh={loadData}
            />
          )}

          {tab === "activity_logs" && <ActivityLogsPanel stats={enqStats} />}

          {tab === "reports" && <ReportsAnalyticsPanel stats={enqStats} />}

          {tab === "users" && <AdminUsersModule onToast={notify} />}

          {tab === "compliance" && <AdminComplianceModule onToast={notify} />}

          {tab === "moderation" && <AdminModerationModule onToast={notify} />}

      {tab === "listings" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="teal" onClick={() => setShowCreateBiz(!showCreateBiz)}>
              <Plus className="h-4 w-4" />
              {showCreateBiz ? "Close Form" : "Add Doctor / Business Listing"}
            </Button>
          </div>

          {showCreateBiz && (
            <Card className="border-teal-300">
              <CardHeader>
                <CardTitle className="text-base">Add Doctor, Clinic, Hospital, Lab or Pharmacy</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAdminCreateBusiness} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    placeholder="Doctor Name (e.g. Dr. R.K. Sinha)"
                    value={bizDoctorName}
                    onChange={(e) => setBizDoctorName(e.target.value)}
                  />
                  <Input
                    required
                    placeholder="Clinic / Hospital / Health Center Name *"
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                  />
                  <select value={bizType} onChange={(e) => setBizType(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm">
                    <option value="DOCTOR">Individual Doctor</option>
                    <option value="CLINIC">Clinic</option>
                    <option value="HOSPITAL">Hospital</option>
                    <option value="DIAGNOSTIC_CENTRE">Diagnostic Centre</option>
                    <option value="PATHOLOGY_LAB">Pathology Lab</option>
                    <option value="PHARMACY">Pharmacy</option>
                    <option value="PHYSIOTHERAPY">Physiotherapy Centre</option>
                    <option value="VETERINARY">Veterinary Clinic</option>
                  </select>
                  <select value={bizCatId} onChange={(e) => setBizCatId(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm">
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={bizLocMode === "MANUAL" ? "default" : "outline"}
                      onClick={() => setBizLocMode("MANUAL")}
                    >
                      Manual City / PIN / State
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={bizLocMode === "SAVED" ? "default" : "outline"}
                      onClick={() => setBizLocMode("SAVED")}
                    >
                      Saved Locations
                    </Button>
                  </div>

                  {bizLocMode === "MANUAL" ? (
                    <div className="sm:col-span-2 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F5F7FA] p-3 sm:grid-cols-5">
                      <select
                        required
                        value={bizState}
                        onChange={(e) => {
                          const nextState = e.target.value;
                          setBizState(nextState);
                          setBizDistrict(INDIA_DISTRICTS_BY_STATE[nextState]?.[0] || "");
                        }}
                        className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        {INDIA_STATES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      {INDIA_DISTRICTS_BY_STATE[bizState]?.length ? (
                        <select
                          required
                          value={bizDistrict}
                          onChange={(e) => setBizDistrict(e.target.value)}
                          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          <option value="">Select District *</option>
                          {INDIA_DISTRICTS_BY_STATE[bizState].map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      ) : (
                        <Input required placeholder="District *" value={bizDistrict} onChange={(e) => setBizDistrict(e.target.value)} />
                      )}
                      <Input required placeholder="City / Town *" value={bizCity} onChange={(e) => setBizCity(e.target.value)} />
                      <Input required placeholder="Area / Locality *" value={bizLocality} onChange={(e) => setBizLocality(e.target.value)} />
                      <Input required placeholder="PIN Code (e.g. 800001) *" value={bizPinCode} onChange={(e) => setBizPinCode(e.target.value)} />
                    </div>
                  ) : (
                    <select value={bizLocId} onChange={(e) => setBizLocId(e.target.value)} className="sm:col-span-2 h-10 rounded-lg border border-slate-300 px-3 text-sm">
                      {locations.filter((l) => l.city && BIHAR_DISTRICTS.includes(l.city as (typeof BIHAR_DISTRICTS)[number])).map((l) => (
                        <option key={l.id} value={l.id}>{l.locality}, {l.city} ({l.pinCode})</option>
                      ))}
                    </select>
                  )}
                  <Input required placeholder="Phone Number *" value={bizPhone} onChange={(e) => setBizPhone(e.target.value)} />
                  <Input type="number" placeholder="Min Consultation Fee (INR)" value={bizFeeMin} onChange={(e) => setBizFeeMin(e.target.value)} />
                  <Input required className="sm:col-span-2" placeholder="Full Street Address *" value={bizAddress} onChange={(e) => setBizAddress(e.target.value)} />
                  <Input className="sm:col-span-2" placeholder="Google Maps Link or Lat, Lng (e.g. https://maps.google.com/?q=22.528,88.3659)" value={bizMapsUrl} onChange={(e) => setBizMapsUrl(e.target.value)} />
                  <Input type="email" placeholder="Doctor Login Email (so this doctor sees appointments)" value={bizDoctorEmail} onChange={(e) => setBizDoctorEmail(e.target.value)} />
                  <Input type="password" placeholder="Doctor Login Password (optional if using Google Firebase)" value={bizDoctorPassword} onChange={(e) => setBizDoctorPassword(e.target.value)} />
                  <textarea required minLength={20} rows={3} className="sm:col-span-2 rounded-lg border border-slate-300 p-3 text-sm" placeholder="Describe healthcare services, doctors, and facilities (min 20 chars) *" value={bizDesc} onChange={(e) => setBizDesc(e.target.value)} />
                  <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={bizAutoApprove} onChange={(e) => setBizAutoApprove(e.target.checked)} className="h-4 w-4 accent-teal-600" />
                    Approve and mark as Verified immediately
                  </label>
                  <div className="sm:col-span-2 flex gap-2">
                    <Button type="submit" variant="teal">Create Listing</Button>
                    <Button type="button" variant="outline" onClick={() => setShowCreateBiz(false)}>Cancel</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <AdminBusinessesModule
            onToast={notify}
            refreshTrigger={bizRefreshTrigger}
            onListingDetailAction={handleAdminListingDetailAction}
          />
        </div>
      )}

      {tab === "subscriptions" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Total Free Listings</p><p className="mt-1 text-2xl font-extrabold text-[#28328C]">{subMetrics.totalFreeUsers}</p></CardContent></Card>
            <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Total Premium Users</p><p className="mt-1 text-2xl font-extrabold text-[#14BEF0]">{subMetrics.totalPremiumUsers}</p></CardContent></Card>
            <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Monthly Recurring Revenue</p><p className="mt-1 text-2xl font-extrabold text-emerald-700">{formatINR(subMetrics.mrrInr)}</p></CardContent></Card>
            <Card><CardContent className="pt-5"><p className="text-xs text-slate-500">Premium Status</p><p className="mt-1 text-lg font-extrabold">{subConfig.premiumPlanEnabled ? "ACTIVE" : "OFF (Free Mode)"}</p></CardContent></Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Global Subscription &amp; Payment Controls</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {[
                  { key: "freePlanEnabled" as const, label: "Free Plan", desc: "Allow free doctor & clinic registrations and listings" },
                  { key: "premiumPlanEnabled" as const, label: "Premium Plan Enabled", desc: "Master switch to show Premium Plan on website" },
                  { key: "premiumRegistrationEnabled" as const, label: "Premium Registration", desc: "Allow new users to select Premium during signup" },
                  { key: "paymentGatewayEnabled" as const, label: "Payment Gateway (Razorpay)", desc: "Enable checkout & payment processing" },
                  { key: "premiumFeaturesEnabled" as const, label: "Premium Features", desc: "Enforce premium feature entitlements on backend" },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F5F7FA] p-3">
                    <div>
                      <p className="font-semibold text-[#28328C]">{item.label}</p>
                      <p className="text-xs text-slate-500">{item.desc}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={subConfig[item.key] ? "default" : "outline"}
                      onClick={() => updateSubConfig({ [item.key]: !subConfig[item.key] })}
                    >
                      {subConfig[item.key] ? "ON" : "OFF"}
                    </Button>
                  </div>
                ))}

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div>
                    <p className="font-semibold text-[#28328C]">Subscription Price ({subConfig.currency}/month)</p>
                    <p className="text-xs text-slate-500">
                      Razorpay Keys: {subMetrics.razorpayConfigured ? "Configured in .env" : "Not configured (safe offline)"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      className="w-24 h-9"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                    />
                    <Button
                      size="sm"
                      onClick={() => updateSubConfig({ premiumPriceInr: Number(priceInput || 400) })}
                    >
                      Save Price
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className={!subConfig.premiumPlanEnabled ? "opacity-75" : ""}>
              <CardHeader>
                <CardTitle className="text-base">
                  Individual Feature Toggles {!subConfig.premiumPlanEnabled && "(Disabled while Premium Plan is OFF)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                {featureFlags.map((flag) => (
                  <div key={flag.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F5F7FA] p-3">
                    <div>
                      <p className="font-semibold text-slate-900">{flag.name}</p>
                      {flag.description && <p className="text-xs text-slate-500">{flag.description}</p>}
                    </div>
                    <Button
                      size="sm"
                      disabled={!subConfig.premiumPlanEnabled}
                      variant={flag.isEnabled ? "default" : "outline"}
                      onClick={() => toggleFeatureFlag(flag.id, !flag.isEnabled)}
                    >
                      {flag.isEnabled ? "ON" : "OFF"}
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Subscription History</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {subHistory.length === 0 ? (
                <p className="text-slate-500">No paid subscriptions recorded yet (platform is running in Free mode).</p>
              ) : (
                subHistory.map((s) => (
                  <div key={s.id} className="flex items-center justify-between border-b border-slate-100 py-2">
                    <div>
                      <p className="font-semibold text-slate-900">{s.business.name} • {s.plan.name}</p>
                      <p className="text-slate-500">
                        {new Date(s.startDate).toLocaleDateString()} → {new Date(s.endDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatINR(s.plan.priceInr)}/mo</p>
                      <Badge variant={s.status === "ACTIVE" ? "success" : "outline"}>{s.status}</Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "verifications" && (
        <div className="space-y-3">
          {verifications.length === 0 ? (
            <p className="text-sm text-slate-500">No pending verification requests.</p>
          ) : (
            verifications.map((v) => (
              <Card key={v.id}>
                <CardContent className="pt-5 flex items-center justify-between gap-4">
                  <div>
                    <Badge variant={v.status === "VERIFIED" ? "success" : v.status === "PENDING" ? "warning" : "destructive"}>
                      {v.status}
                    </Badge>
                    <h3 className="mt-1 font-bold text-slate-900">{v.business.name}</h3>
                    <p className="text-xs text-slate-600">
                      {v.documentType}: <strong>{v.documentNumber}</strong> • Submitted by {v.submittedBy.name}
                    </p>
                  </div>
                  {v.status === "PENDING" && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="teal" onClick={() => moderateItem(v.id, "VERIFICATION", "VERIFIED")}>
                        Verify &amp; Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => moderateItem(v.id, "VERIFICATION", "REJECTED")}>
                        Reject
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "taxonomy" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Categories ({categories.length})</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateCategory} className="flex gap-2">
                <Input required placeholder="New Category Name (e.g. Homeopathy)" value={catName} onChange={(e) => setCatName(e.target.value)} />
                <Button type="submit" size="sm"><Plus className="h-4 w-4" /> Add</Button>
              </form>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <Badge key={c.id} variant="outline">{c.name}</Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Hierarchical Locations ({locations.length})</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateLocation} className="grid grid-cols-2 gap-2">
                <Input readOnly value={locState} className="bg-slate-100 font-semibold text-[#28328C]" />
                <select
                  required
                  value={locCity}
                  onChange={(e) => setLocCity(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Select Bihar District *</option>
                  {BIHAR_DISTRICTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <Input required placeholder="Locality" value={locLocality} onChange={(e) => setLocLocality(e.target.value)} />
                <Input required placeholder="PIN Code" value={locPin} onChange={(e) => setLocPin(e.target.value)} />
                <Button type="submit" size="sm" className="col-span-2"><Plus className="h-4 w-4" /> Add Bihar Location</Button>
              </form>
              <div className="max-h-48 overflow-y-auto space-y-1 text-xs text-slate-600">
                {locations.map((l) => (
                  <div key={l.id} className="flex justify-between border-b border-slate-100 py-1">
                    <span>{l.locality}, {l.city}</span>
                    <span className="font-mono">{l.pinCode}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "reviews" && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-slate-500">
                No reviews to moderate.
              </CardContent>
            </Card>
          ) : (
            reviews.map((r) => (
            <Card key={r.id}>
              <CardContent className="pt-5 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant={r.status === "PUBLISHED" ? "success" : r.status === "FLAGGED" ? "warning" : "destructive"}>
                      {r.status}
                    </Badge>
                    <span className="text-xs font-semibold">{r.business.name}</span>
                    {r.reportCount > 0 && <span className="text-xs text-red-600">Reports: {r.reportCount}</span>}
                  </div>
                  <p className="mt-1 text-sm text-slate-800">{r.comment}</p>
                  <p className="text-xs text-slate-500">By {r.user.name} • Rating: {r.rating}/5</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => moderateItem(r.id, "REVIEW", "PUBLISHED")}>
                    Publish
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => moderateItem(r.id, "REVIEW", "REMOVED")}>
                    Remove
                  </Button>
                </div>
              </CardContent>
            </Card>
            ))
          )}
        </div>
      )}

      {tab === "payments" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Recent Payments</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {payments.length === 0 ? <p className="text-slate-500">No payments recorded yet.</p> : payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between border-b border-slate-100 py-2">
                  <div>
                    <p className="font-semibold text-slate-900">{p.purpose} • {p.business?.name || "N/A"}</p>
                    <p className="text-slate-500">{p.razorpayOrderId}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">{formatINR(p.amountInr)}</p>
                    <Badge variant={p.status === "PAID" ? "success" : "outline"}>{p.status}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Security &amp; Admin Audit Logs</CardTitle></CardHeader>
            <CardContent className="max-h-96 overflow-y-auto space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="border-b border-slate-100 py-2">
                  <div className="flex justify-between">
                    <span className="font-semibold text-blue-800">{log.action}</span>
                    <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-600">
                    {log.entityType} ({log.entityId}) • Actor: {log.actor?.email || "System"}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
