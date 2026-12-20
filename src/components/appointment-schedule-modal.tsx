"use client";

import { useState } from "react";
import { Calendar, Clock, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface ScheduleHourItem {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  shift2OpenTime?: string | null;
  shift2CloseTime?: string | null;
  isClosed: boolean;
}

const DAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function buildInitialHours(existing?: ScheduleHourItem[]): ScheduleHourItem[] {
  const byDay = new Map<number, ScheduleHourItem>();
  for (const h of existing || []) {
    byDay.set(h.dayOfWeek, h);
  }
  return [0, 1, 2, 3, 4, 5, 6].map((day) => {
    const found = byDay.get(day);
    return (
      found || {
        dayOfWeek: day,
        openTime: "09:00",
        closeTime: "13:30",
        shift2OpenTime: "17:00",
        shift2CloseTime: "20:30",
        isClosed: day === 0,
      }
    );
  });
}

export function AppointmentScheduleModal({
  businessId,
  businessName,
  initialHours,
  initialBlockedDates,
  initialSlotDuration,
  onClose,
  onSaved,
}: {
  businessId: string;
  businessName: string;
  initialHours?: ScheduleHourItem[];
  initialBlockedDates?: string[] | null;
  initialSlotDuration?: number | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [hours, setHours] = useState<ScheduleHourItem[]>(() =>
    buildInitialHours(initialHours)
  );
  const [blockedDates, setBlockedDates] = useState<string[]>(() =>
    Array.isArray(initialBlockedDates) ? [...initialBlockedDates].sort() : []
  );
  const [slotDuration, setSlotDuration] = useState<number>(
    initialSlotDuration && initialSlotDuration >= 5 && initialSlotDuration <= 120
      ? initialSlotDuration
      : 15
  );
  const [newBlockedDate, setNewBlockedDate] = useState("");
  const [saving, setSaving] = useState(false);

  function updateDay(dayOfWeek: number, patch: Partial<ScheduleHourItem>) {
    setHours((prev) =>
      prev.map((h) => (h.dayOfWeek === dayOfWeek ? { ...h, ...patch } : h))
    );
  }

  function applyMondayToAllOpen() {
    const mon = hours.find((h) => h.dayOfWeek === 1);
    if (!mon) return;
    setHours((prev) =>
      prev.map((h) =>
        h.isClosed
          ? h
          : {
              ...h,
              openTime: mon.openTime,
              closeTime: mon.closeTime,
              shift2OpenTime: mon.shift2OpenTime || null,
              shift2CloseTime: mon.shift2CloseTime || null,
            }
      )
    );
  }

  function addBlockedDate() {
    if (!newBlockedDate || !/^\d{4}-\d{2}-\d{2}$/.test(newBlockedDate)) return;
    if (!blockedDates.includes(newBlockedDate)) {
      setBlockedDates((prev) => [...prev, newBlockedDate].sort());
    }
    setNewBlockedDate("");
  }

  function removeBlockedDate(dateStr: string) {
    setBlockedDates((prev) => prev.filter((d) => d !== dateStr));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const [hRes, dRes, sRes] = await Promise.all([
        fetch(`/api/owner/businesses/${businessId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "UPDATE_HOURS", hours }),
        }),
        fetch(`/api/owner/businesses/${businessId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "UPDATE_BLOCKED_DATES", blockedDates }),
        }),
        fetch(`/api/owner/businesses/${businessId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_SLOT_DURATION",
            slotDurationMinutes: slotDuration,
          }),
        }),
      ]);
      if (!hRes.ok || !dRes.ok || !sRes.ok) {
        onSaved("Failed to save appointment schedule");
        return;
      }
      onSaved("Appointment days, dates, timings & slot duration updated!");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#28328C] flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#14BEF0]" />
              Appointment Days, Dates &amp; Timings
            </h2>
            <p className="text-xs text-slate-500">{businessName}</p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-4 space-y-5">
          {/* Slot Duration Control */}
          <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-800">
              Slot Duration per Appointment (Default: 15 minutes)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {[5, 10, 15, 20, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setSlotDuration(mins)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    slotDuration === mins
                      ? "border-[#14BEF0] bg-[#14BEF0] text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {mins} min{mins === 15 ? " (Default)" : ""}
                </button>
              ))}
              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-xs text-slate-600">Custom (min):</span>
                <Input
                  type="number"
                  min={5}
                  max={120}
                  value={slotDuration}
                  onChange={(e) => setSlotDuration(Math.max(5, Math.min(120, Number(e.target.value || 15))))}
                  className="h-8 w-20 bg-white text-xs"
                />
              </div>
            </div>
          </div>

          {/* Weekly Days & Shift Times */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-800">
                1. Weekly Working Days &amp; Shift Timings ({slotDuration}-min slots generated automatically)
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={applyMondayToAllOpen}
              >
                Copy Monday Times to Open Days
              </Button>
            </div>

            <div className="space-y-2">
              {hours.map((h) => (
                <div
                  key={h.dayOfWeek}
                  className={`grid grid-cols-1 items-center gap-2 rounded-xl border p-3 text-xs sm:grid-cols-12 ${
                    h.isClosed
                      ? "border-slate-200 bg-slate-50 text-slate-400"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!h.isClosed}
                      onChange={(e) =>
                        updateDay(h.dayOfWeek, { isClosed: !e.target.checked })
                      }
                      className="h-4 w-4 accent-[#14BEF0]"
                    />
                    <span className="font-semibold text-slate-800">
                      {DAY_LABELS[h.dayOfWeek]}
                    </span>
                    {h.isClosed && (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Closed
                      </span>
                    )}
                  </div>

                  {!h.isClosed ? (
                    <>
                      <div className="sm:col-span-4 flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 shrink-0">Shift 1:</span>
                        <input
                          type="time"
                          value={h.openTime}
                          onChange={(e) =>
                            updateDay(h.dayOfWeek, { openTime: e.target.value })
                          }
                          className="h-8 rounded border border-slate-300 px-1.5 text-xs"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          value={h.closeTime}
                          onChange={(e) =>
                            updateDay(h.dayOfWeek, { closeTime: e.target.value })
                          }
                          className="h-8 rounded border border-slate-300 px-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-5 flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 shrink-0">Shift 2:</span>
                        <input
                          type="time"
                          value={h.shift2OpenTime || ""}
                          onChange={(e) =>
                            updateDay(h.dayOfWeek, {
                              shift2OpenTime: e.target.value || null,
                            })
                          }
                          className="h-8 rounded border border-slate-300 px-1.5 text-xs"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          value={h.shift2CloseTime || ""}
                          onChange={(e) =>
                            updateDay(h.dayOfWeek, {
                              shift2CloseTime: e.target.value || null,
                            })
                          }
                          className="h-8 rounded border border-slate-300 px-1.5 text-xs"
                        />
                        {(h.shift2OpenTime || h.shift2CloseTime) && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDay(h.dayOfWeek, {
                                shift2OpenTime: null,
                                shift2CloseTime: null,
                              })
                            }
                            className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-9 text-[11px] italic text-slate-400">
                      No appointments available on {DAY_LABELS[h.dayOfWeek]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Specific Holiday / Leave / Blocked Dates */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F5F7FA] p-4">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[#14BEF0]" />
              2. Specific Unavailable / Holiday Dates
            </h3>
            <p className="text-xs text-slate-500">
              Select specific calendar dates when appointments should be closed (holidays, leave,
              etc.).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                value={newBlockedDate}
                onChange={(e) => setNewBlockedDate(e.target.value)}
                className="w-48 bg-white"
              />
              <Button type="button" size="sm" variant="outline" onClick={addBlockedDate}>
                <Plus className="h-3.5 w-3.5" /> Add Closed Date
              </Button>
            </div>

            {blockedDates.length === 0 ? (
              <p className="text-xs text-slate-400">No specific dates blocked.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {blockedDates.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800"
                  >
                    {d}
                    <button
                      type="button"
                      onClick={() => removeBlockedDate(d)}
                      className="text-rose-600 hover:text-rose-900 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="teal" disabled={saving} onClick={handleSave}>
            {saving ? "Saving..." : "Save Appointment Schedule"}
          </Button>
        </div>
      </div>
    </div>
  );
}
