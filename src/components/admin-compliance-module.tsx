"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, FileText, Trash2, Save, CheckCircle2, Clock, AlertTriangle } from "lucide-react";

type DeletionRequestItem = {
  id: string;
  userId: string;
  reason: string | null;
  status: "PENDING" | "IN_PROGRESS" | "DONE" | "REJECTED";
  expectedBy: string | null;
  completedAt: string | null;
  adminNotes: string | null;
  processedBy: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phoneMasked: string;
    role: string;
    isActive: boolean;
  } | null;
};

type LegalDocItem = {
  id: string;
  slug: string;
  title: string;
  version: string;
  content: string;
  isDraft: boolean;
  publishedAt: string;
};

type ConsentStatItem = {
  purpose: string;
  status: string;
  count: number;
};

type Props = {
  onToast: (message: string, type?: "success" | "error") => void;
};

export function AdminComplianceModule({ onToast }: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Settings state
  const [grievanceOfficerName, setGrievanceOfficerName] = useState("");
  const [grievanceOfficerEmail, setGrievanceOfficerEmail] = useState("");
  const [grievanceResponseTime, setGrievanceResponseTime] = useState("");
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);

  // Deletion requests
  const [deletionRequests, setDeletionRequests] = useState<DeletionRequestItem[]>([]);
  const [notesByReqId, setNotesByReqId] = useState<Record<string, string>>({});

  // Legal docs
  const [legalDocs, setLegalDocs] = useState<LegalDocItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState("privacy");
  const [docTitle, setDocTitle] = useState("");
  const [docVersion, setDocVersion] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docIsDraft, setDocIsDraft] = useState(true);

  // Consent stats
  const [consentStats, setConsentStats] = useState<ConsentStatItem[]>([]);

  async function loadCompliance() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/compliance");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load compliance data");

      setGrievanceOfficerName(data.settings.grievanceOfficerName || "");
      setGrievanceOfficerEmail(data.settings.grievanceOfficerEmail || "");
      setGrievanceResponseTime(data.settings.grievanceResponseTime || "");
      setAnalyticsEnabled(Boolean(data.settings.analyticsEnabled));
      setDeletionRequests(data.deletionRequests || []);
      setLegalDocs(data.legalDocuments || []);
      setConsentStats(data.consentStats || []);

      const activeDoc = (data.legalDocuments || []).find(
        (d: LegalDocItem) => d.slug === selectedSlug
      ) || (data.legalDocuments || [])[0];
      if (activeDoc) {
        setSelectedSlug(activeDoc.slug);
        setDocTitle(activeDoc.title);
        setDocVersion(activeDoc.version);
        setDocContent(activeDoc.content);
        setDocIsDraft(activeDoc.isDraft);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load compliance data", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCompliance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSelectDoc(slug: string) {
    setSelectedSlug(slug);
    const found = legalDocs.find((d) => d.slug === slug);
    if (found) {
      setDocTitle(found.title);
      setDocVersion(found.version);
      setDocContent(found.content);
      setDocIsDraft(found.isDraft);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/compliance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_settings",
          grievanceOfficerName,
          grievanceOfficerEmail,
          grievanceResponseTime,
          analyticsEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      onToast("Grievance & analytics settings updated", "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveLegalDoc(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/compliance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_legal_doc",
          slug: selectedSlug,
          title: docTitle,
          version: docVersion,
          content: docContent,
          isDraft: docIsDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save legal document");
      onToast(`Saved ${selectedSlug} (v${docVersion})`, "success");
      await loadCompliance();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateDeletion(
    requestId: string,
    status: "IN_PROGRESS" | "DONE" | "REJECTED"
  ) {
    if (
      status === "DONE" &&
      !window.confirm(
        "Mark DONE and anonymize this user's personal data (name, email, phone, enquiry messages)? Anonymized appointment counts will be preserved."
      )
    ) {
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/compliance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_deletion_request",
          requestId,
          status,
          adminNotes: notesByReqId[requestId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update deletion request");
      onToast(
        status === "DONE"
          ? "User personal data anonymized and deletion request marked DONE"
          : `Deletion request updated to ${status}`,
        "success"
      );
      await loadCompliance();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Loading DPDP privacy &amp; compliance controls...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
        <div>
          <p className="font-semibold">[DRAFT - needs lawyer review] Privacy &amp; DPDP Act 2023 Readiness Controls</p>
          <p className="text-xs text-amber-800 mt-0.5">
            All legal policies and consent wording are drafts pending legal review. Never claim full statutory compliance in public copy until approved by counsel.
          </p>
        </div>
      </div>

      {/* Consent Records Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {["BOOKING", "REMINDERS", "MARKETING"].map((purpose) => {
          const given = consentStats.find((c) => c.purpose === purpose && c.status === "GIVEN")?.count || 0;
          const withdrawn = consentStats.find((c) => c.purpose === purpose && c.status === "WITHDRAWN")?.count || 0;
          return (
            <div key={purpose} className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{purpose} Consent</p>
              <div className="mt-2 flex items-baseline gap-4">
                <span className="text-2xl font-bold text-emerald-700">{given}</span>
                <span className="text-xs text-gray-500">Given</span>
                <span className="text-lg font-semibold text-rose-600">{withdrawn}</span>
                <span className="text-xs text-gray-500">Withdrawn</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Grievance Officer & Analytics Settings */}
      <form onSubmit={handleSaveSettings} className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#28328C]" />
            <h2 className="text-base font-bold text-gray-900">Grievance Officer &amp; Analytics Notice</h2>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#28328C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e266d] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save Settings
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Grievance Officer Name</label>
            <input
              type="text"
              value={grievanceOfficerName}
              onChange={(e) => setGrievanceOfficerName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Grievance Contact Email</label>
            <input
              type="email"
              value={grievanceOfficerEmail}
              onChange={(e) => setGrievanceOfficerEmail(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Expected Response Time</label>
            <input
              type="text"
              value={grievanceResponseTime}
              onChange={(e) => setGrievanceResponseTime(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-gray-700 pt-1">
          <input
            type="checkbox"
            checked={analyticsEnabled}
            onChange={(e) => setAnalyticsEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-[#28328C]"
          />
          <span>
            Enable non-essential analytics / cookie notice banner on user website (keep OFF if no non-essential cookies are used)
          </span>
        </label>
      </form>

      {/* Data Deletion Requests */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Trash2 className="h-5 w-5 text-rose-600" />
          <h2 className="text-base font-bold text-gray-900">
            Account &amp; Data Deletion Requests ({deletionRequests.length})
          </h2>
        </div>

        {deletionRequests.length === 0 ? (
          <p className="text-sm text-gray-500">No data deletion requests submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Reason</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Expected By</th>
                  <th className="py-2.5 pr-4">Admin Notes</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {deletionRequests.map((req) => (
                  <tr key={req.id} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-gray-900">{req.user?.name || "Unknown"}</p>
                      <p className="text-xs text-gray-500">{req.user?.email}</p>
                      <p className="text-xs text-gray-500">{req.user?.phoneMasked}</p>
                    </td>
                    <td className="py-3 pr-4 max-w-xs text-xs text-gray-700">
                      {req.reason || "No reason provided"}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          req.status === "DONE"
                            ? "bg-emerald-100 text-emerald-800"
                            : req.status === "IN_PROGRESS"
                              ? "bg-blue-100 text-blue-800"
                              : req.status === "REJECTED"
                                ? "bg-gray-100 text-gray-700"
                                : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {req.status === "DONE" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                        {req.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-gray-600">
                      {req.expectedBy ? new Date(req.expectedBy).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="py-3 pr-4">
                      <input
                        type="text"
                        placeholder={req.adminNotes || "Internal note..."}
                        value={notesByReqId[req.id] ?? ""}
                        onChange={(e) =>
                          setNotesByReqId((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        disabled={req.status === "DONE"}
                        className="w-44 rounded border border-gray-300 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-3">
                      {req.status !== "DONE" && req.status !== "REJECTED" ? (
                        <div className="flex flex-wrap gap-1.5">
                          {req.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleUpdateDeletion(req.id, "IN_PROGRESS")}
                              className="rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              In Progress
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleUpdateDeletion(req.id, "DONE")}
                            className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            Anonymize &amp; Done
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">
                          {req.completedAt ? `Completed ${new Date(req.completedAt).toLocaleDateString("en-IN")}` : "Closed"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Versioned Legal Documents Editor */}
      <form onSubmit={handleSaveLegalDoc} className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#28328C]" />
            <h2 className="text-base font-bold text-gray-900">Versioned Legal Pages (Editable Drafts)</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {legalDocs.map((doc) => (
              <button
                key={doc.slug}
                type="button"
                onClick={() => handleSelectDoc(doc.slug)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                  selectedSlug === doc.slug
                    ? "border-[#28328C] bg-[#28328C] text-white"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
                }`}
              >
                {doc.slug} (v{doc.version})
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">Page Title</label>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Version (bump to require re-acceptance)
            </label>
            <input
              type="text"
              value={docVersion}
              onChange={(e) => setDocVersion(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Document Content (Markdown / Plain Text)
          </label>
          <textarea
            rows={10}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={docIsDraft}
              onChange={(e) => setDocIsDraft(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-[#28328C]"
            />
            <span>Show &ldquo;[DRAFT - needs lawyer review]&rdquo; banner on public page</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#28328C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e266d] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save &amp; Publish Version
          </button>
        </div>
      </form>
    </div>
  );
}
