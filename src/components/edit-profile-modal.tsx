"use client";

import { useState } from "react";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INDIA_STATES, INDIA_DISTRICTS_BY_STATE } from "@/lib/india-locations";

export interface EditableAdminBusiness {
  id: string;
  name: string;
  phone: string;
  whatsappNumber?: string | null;
  description?: string;
  addressLine1?: string;
  consultationFeeMin?: number | null;
  location: {
    state?: string;
    area?: string;
    city: string;
    locality: string;
    pinCode: string;
  };
}

export function EditProfileModal({
  business,
  onClose,
  onSaved,
}: {
  business: EditableAdminBusiness;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState(business.name);
  const [phone, setPhone] = useState(business.phone);
  const [whatsappNumber, setWhatsappNumber] = useState(business.whatsappNumber || "");
  const [feeMin, setFeeMin] = useState(String(business.consultationFeeMin ?? 500));
  const [state, setState] = useState(business.location.state || "Bihar");
  const [district, setDistrict] = useState(
    business.location.area || business.location.city || "Patna"
  );
  const [city, setCity] = useState(business.location.city || "");
  const [locality, setLocality] = useState(business.location.locality || "");
  const [pinCode, setPinCode] = useState(business.location.pinCode || "");
  const [addressLine1, setAddressLine1] = useState(business.addressLine1 || "");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [description, setDescription] = useState(business.description || "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/owner/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          whatsappNumber: whatsappNumber || null,
          consultationFeeMin: feeMin ? Number(feeMin) : undefined,
          addressLine1,
          description,
          ...(googleMapsUrl ? { googleMapsUrl } : {}),
          manualLocation: {
            state,
            district,
            city: city.trim() || district,
            locality,
            pinCode,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onSaved(data.error || "Failed to update listing");
        return;
      }
      onSaved("Listing profile & address updated!");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-[#28328C] flex items-center gap-2">
            <Pencil className="h-4 w-4 text-[#14BEF0]" />
            Edit Listing Profile &amp; Address
          </h2>
          <Button size="sm" variant="ghost" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Doctor / Clinic / Hospital Name *
            </label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Phone *</label>
            <Input required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              WhatsApp Number
            </label>
            <Input
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="Optional"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Consultation Fee (INR)
            </label>
            <Input
              type="number"
              value={feeMin}
              onChange={(e) => setFeeMin(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">State *</label>
            <select
              required
              value={state}
              onChange={(e) => {
                const next = e.target.value;
                setState(next);
                setDistrict(INDIA_DISTRICTS_BY_STATE[next]?.[0] || "");
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              {INDIA_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">District *</label>
            {INDIA_DISTRICTS_BY_STATE[state]?.length ? (
              <select
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Select District</option>
                {INDIA_DISTRICTS_BY_STATE[state].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="District"
              />
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              City / Town *
            </label>
            <Input required value={city} onChange={(e) => setCity(e.target.value)} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Area / Locality *
            </label>
            <Input required value={locality} onChange={(e) => setLocality(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">PIN Code *</label>
            <Input required value={pinCode} onChange={(e) => setPinCode(e.target.value)} />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Full Street Address *
            </label>
            <Input
              required
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Google Maps Link or Lat, Lng (optional)
            </label>
            <Input
              value={googleMapsUrl}
              onChange={(e) => setGoogleMapsUrl(e.target.value)}
              placeholder="https://maps.google.com/?q=..."
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              About / Description *
            </label>
            <textarea
              required
              minLength={20}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" disabled={saving}>
              {saving ? "Saving..." : "Save Profile & Address"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
