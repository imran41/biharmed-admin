"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Flag, Plus, Save, ShieldAlert, Star, Trash2, XCircle } from "lucide-react";

type FlaggedListing = {
  id: string;
  name: string;
  description: string;
  status: string;
  flaggedPhrases: string[] | null;
  moderationReason: string | null;
  category: { name: string };
  location: { city: string; locality: string };
  owner: { user: { name: string; email: string } };
};

type ComplaintItem = {
  id: string;
  category: string;
  subject: string;
  description: string;
  reporterEmail: string;
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "DISMISSED";
  resolutionNotes: string | null;
  createdAt: string;
  business: { id: string; name: string; slug: string; status: string } | null;
};

type PendingReviewItem = {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  status: string;
  createdAt: string;
  business: { id: string; name: string };
  user: { name: string; email: string };
};

type BlocklistItem = {
  phrase: string;
  language: "en" | "hi";
  category: string;
};

export function AdminModerationModule({
  onToast,
}: {
  onToast: (message: string, type?: "success" | "error") => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [listings, setListings] = useState<FlaggedListing[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [reviews, setReviews] = useState<PendingReviewItem[]>([]);
  const [blocklist, setBlocklist] = useState<BlocklistItem[]>([]);

  const [editMap, setEditMap] = useState<Record<string, { name: string; description: string; reason: string }>>({});
  const [complaintNotes, setComplaintNotes] = useState<Record<string, string>>({});

  // New blocklist term
  const [newPhrase, setNewPhrase] = useState("");
  const [newLang, setNewLang] = useState<"en" | "hi">("en");
  const [newCategory, setNewCategory] = useState("Guaranteed Cure");

  async function loadModeration() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/moderation");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load moderation queue");
      setListings(data.needsReviewListings || []);
      setComplaints(data.complaints || []);
      setReviews(data.pendingReviews || []);
      setBlocklist(data.blocklist || []);

      const nextEditMap: Record<string, { name: string; description: string; reason: string }> = {};
      for (const l of data.needsReviewListings || []) {
        nextEditMap[l.id] = {
          name: l.name,
          description: l.description,
          reason: "",
        };
      }
      setEditMap(nextEditMap);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Load failed", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadModeration();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleListingDecision(
    businessId: string,
    decision: "APPROVE" | "EDIT_AND_APPROVE" | "REJECT"
  ) {
    const edits = editMap[businessId] || { name: "", description: "", reason: "" };
    if (decision === "REJECT" && !edits.reason.trim()) {
      onToast("Please enter a rejection reason", "error");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "moderate_listing",
          businessId,
          decision,
          reason: edits.reason.trim() || undefined,
          ...(decision === "EDIT_AND_APPROVE"
            ? { editedName: edits.name, editedDescription: edits.description }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Moderation failed");
      onToast(`Listing ${decision === "REJECT" ? "rejected" : "approved"}`, "success");
      await loadModeration();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleComplaintAction(
    complaintId: string,
    status: "IN_REVIEW" | "RESOLVED" | "DISMISSED",
    suspendListing = false
  ) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_complaint",
          complaintId,
          status,
          resolutionNotes: complaintNotes[complaintId] || undefined,
          suspendListing,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update report");
      onToast(suspendListing ? "Listing suspended & report resolved" : `Report marked ${status}`, "success");
      await loadModeration();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleReviewDecision(reviewId: string, status: "PUBLISHED" | "REMOVED") {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "moderate_review", reviewId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to moderate review");
      onToast(`Review ${status === "PUBLISHED" ? "approved" : "removed"}`, "success");
      await loadModeration();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Moderation failed", "error");
    } finally {
      setSaving(false);
    }
  }

  function handleAddBlocklistTerm() {
    const phrase = newPhrase.trim();
    if (!phrase) return;
    if (blocklist.some((b) => b.phrase.toLowerCase() === phrase.toLowerCase())) {
      onToast("Phrase already exists in blocklist", "error");
      return;
    }
    setBlocklist((prev) => [...prev, { phrase, language: newLang, category: newCategory }]);
    setNewPhrase("");
  }

  async function handleSaveBlocklist() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_blocklist", blocklist }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save blocklist");
      onToast("Content blocklist saved", "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Loading content moderation &amp; reports queue...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Flagged Listings Queue */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <h2 className="text-base font-bold text-gray-900">
            Listings Flagged for Moderation (NEEDS_REVIEW: {listings.length})
          </h2>
        </div>

        {listings.length === 0 ? (
          <p className="text-sm text-gray-500">No listings currently waiting in NEEDS_REVIEW.</p>
        ) : (
          <div className="space-y-4">
            {listings.map((item) => {
              const draft = editMap[item.id] || {
                name: item.name,
                description: item.description,
                reason: "",
              };
              return (
                <div key={item.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900">
                        {item.name} ({item.category.name})
                      </p>
                      <p className="text-xs text-gray-600">
                        {item.location.locality}, {item.location.city} • Owner: {item.owner.user.name} ({item.owner.user.email})
                      </p>
                    </div>
                    {Array.isArray(item.flaggedPhrases) && item.flaggedPhrases.length > 0 && (
                      <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">
                        Flagged: {item.flaggedPhrases.join(", ")}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Edit Title</label>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setEditMap((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, name: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Moderation Note / Rejection Reason
                      </label>
                      <input
                        type="text"
                        placeholder="Reason (required for Reject)..."
                        value={draft.reason}
                        onChange={(e) =>
                          setEditMap((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, reason: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Edit Description</label>
                    <textarea
                      rows={3}
                      value={draft.description}
                      onChange={(e) =>
                        setEditMap((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, description: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleListingDecision(item.id, "EDIT_AND_APPROVE")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#28328C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e266d]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Save Edits &amp; Approve
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleListingDecision(item.id, "APPROVE")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Approve As-Is
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleListingDecision(item.id, "REJECT")}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Reported Listings Queue */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Flag className="h-5 w-5 text-rose-600" />
          <h2 className="text-base font-bold text-gray-900">
            Reported Listings Queue ({complaints.length})
          </h2>
        </div>

        {complaints.length === 0 ? (
          <p className="text-sm text-gray-500">No listing reports submitted.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Listing &amp; Category</th>
                  <th className="py-2 pr-4">Details</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Resolution Note</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {complaints.map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-gray-900">{c.business?.name || "General"}</p>
                      <p className="text-xs font-medium text-rose-700">{c.category}</p>
                      <p className="text-xs text-gray-500">By: {c.reporterEmail}</p>
                    </td>
                    <td className="py-3 pr-4 max-w-xs text-xs text-gray-700">{c.description}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-800">
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <input
                        type="text"
                        placeholder={c.resolutionNotes || "Resolution note..."}
                        value={complaintNotes[c.id] ?? ""}
                        onChange={(e) =>
                          setComplaintNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        className="w-40 rounded border border-gray-300 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleComplaintAction(c.id, "RESOLVED", false)}
                          className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white"
                        >
                          Resolve
                        </button>
                        {c.business && c.business.status !== "SUSPENDED" && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleComplaintAction(c.id, "RESOLVED", true)}
                            className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white"
                          >
                            Suspend Listing
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleComplaintAction(c.id, "DISMISSED", false)}
                          className="rounded border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-700"
                        >
                          Dismiss
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Pending Experience Reviews */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 text-amber-500" />
          <h2 className="text-base font-bold text-gray-900">
            Pending Experience Reviews ({reviews.length})
          </h2>
        </div>

        {reviews.length === 0 ? (
          <p className="text-sm text-gray-500">No reviews pending moderation.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-lg border border-gray-200 p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <p className="text-xs text-gray-500">
                    {r.business.name} • By {r.user.name} ({r.rating}★)
                  </p>
                  {r.title && <p className="text-sm font-semibold text-gray-900">{r.title}</p>}
                  <p className="text-sm text-gray-700">{r.comment}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleReviewDecision(r.id, "PUBLISHED")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleReviewDecision(r.id, "REMOVED")}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Configurable Content Blocklist (EN + HI) */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#28328C]" />
            <h2 className="text-base font-bold text-gray-900">
              Configurable Content Blocklist ({blocklist.length} phrases)
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveBlocklist}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#28328C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e266d]"
          >
            <Save className="h-3.5 w-3.5" />
            Save Blocklist
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Add blocked phrase (English or Hindi)..."
            value={newPhrase}
            onChange={(e) => setNewPhrase(e.target.value)}
            className="flex-1 min-w-[220px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <select
            value={newLang}
            onChange={(e) => setNewLang(e.target.value as "en" | "hi")}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="en">English</option>
            <option value="hi">Hindi</option>
          </select>
          <input
            type="text"
            placeholder="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="w-44 rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleAddBlocklistTerm}
            className="inline-flex items-center gap-1 rounded-lg border border-[#28328C] px-3 py-2 text-xs font-semibold text-[#28328C] hover:bg-blue-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {blocklist.map((entry, idx) => (
            <span
              key={`${entry.phrase}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-800"
            >
              <span className="font-semibold">{entry.phrase}</span>
              <span className="text-[10px] uppercase text-gray-500">[{entry.language}]</span>
              <button
                type="button"
                aria-label={`Remove ${entry.phrase}`}
                onClick={() => setBlocklist((prev) => prev.filter((_, i) => i !== idx))}
                className="text-gray-400 hover:text-rose-600"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
