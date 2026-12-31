"use client";

import { useState } from "react";
import { Pencil, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INDIA_STATES, INDIA_DISTRICTS_BY_STATE } from "@/lib/india-locations";

async function fileToCompressedDataUrl(file: File, maxSize = 512): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a JPG, PNG, or WebP image.");
  }
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Invalid image file."));
    image.src = rawUrl;
  });

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/webp", 0.85);
}

export interface EditableDoctorItem {
  id?: string;
  name: string;
  specialization: string;
  qualification?: string;
  experienceYears?: number;
  registrationNumber?: string | null;
  photoUrl?: string | null;
  consultationFee?: number | null;
}

export interface EditableAdminBusiness {
  id: string;
  name: string;
  logoUrl?: string | null;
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
  doctors?: EditableDoctorItem[];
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
  const [logoUrl, setLogoUrl] = useState(business.logoUrl || "");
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
  const [doctors, setDoctors] = useState<
    {
      id?: string;
      name: string;
      specialization: string;
      qualification: string;
      experienceYears: string;
      registrationNumber: string;
      photoUrl: string;
      consultationFee: string;
    }[]
  >(() =>
    (business.doctors || []).map((d) => ({
      id: d.id,
      name: d.name || "",
      specialization: d.specialization || "",
      qualification: d.qualification || "MBBS",
      experienceYears: String(d.experienceYears ?? 0),
      registrationNumber: d.registrationNumber || "",
      photoUrl: d.photoUrl || "",
      consultationFee: d.consultationFee != null ? String(d.consultationFee) : "",
    }))
  );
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
          logoUrl: logoUrl.trim() || null,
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
          doctors: doctors
            .filter((d) => d.name.trim() && d.specialization.trim())
            .map((d) => ({
              id: d.id,
              name: d.name.trim(),
              specialization: d.specialization.trim(),
              qualification: d.qualification.trim() || "MBBS",
              experienceYears: Number(d.experienceYears || 0),
              registrationNumber: d.registrationNumber.trim() || null,
              photoUrl: d.photoUrl.trim() || null,
              consultationFee: d.consultationFee.trim()
                ? Number(d.consultationFee)
                : null,
            })),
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

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Profile Picture / Clinic Logo (optional)
            </label>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              {logoUrl.trim() ? (
                <img
                  src={logoUrl.trim()}
                  alt="Preview"
                  className="h-12 w-12 rounded-lg border border-slate-200 object-cover shrink-0 bg-white"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400">
                  <Upload className="h-4 w-4" />
                </div>
              )}
              <div className="flex-1 min-w-[180px]">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const compressed = await fileToCompressedDataUrl(file);
                      setLogoUrl(compressed);
                    } catch (err) {
                      onSaved(err instanceof Error ? err.message : "Failed to load image");
                    }
                  }}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#28328C] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#1e266d] cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Upload JPG, PNG, or WebP from your device.
                </p>
              </div>
              {logoUrl.trim() && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setLogoUrl("")}
                  className="text-xs text-rose-600 hover:text-rose-700"
                >
                  Remove
                </Button>
              )}
            </div>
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

          <div className="sm:col-span-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#28328C]">
                Doctors &amp; Experience ({doctors.length})
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDoctors((prev) => [
                    ...prev,
                    {
                      name: "",
                      specialization: "",
                      qualification: "MBBS",
                      experienceYears: "0",
                      registrationNumber: "",
                      photoUrl: "",
                      consultationFee: feeMin || "",
                    },
                  ])
                }
              >
                + Add Doctor
              </Button>
            </div>
            {doctors.length === 0 ? (
              <p className="text-xs text-slate-500">
                No doctors listed yet. Click &ldquo;+ Add Doctor&rdquo; to add one.
              </p>
            ) : (
              <div className="space-y-3">
                {doctors.map((doc, idx) => (
                  <div
                    key={doc.id || `new-${idx}`}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-3"
                  >
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Doctor Name *
                      </label>
                      <Input
                        required
                        value={doc.name}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Dr. Name"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Specialization *
                      </label>
                      <Input
                        required
                        value={doc.specialization}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, specialization: e.target.value } : item
                            )
                          )
                        }
                        placeholder="e.g. Dentists, Physicians"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Qualification *
                      </label>
                      <Input
                        required
                        value={doc.qualification}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, qualification: e.target.value } : item
                            )
                          )
                        }
                        placeholder="e.g. MBBS, BDS, MD"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Experience (Years)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={80}
                        value={doc.experienceYears}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, experienceYears: e.target.value } : item
                            )
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Registration No. (optional)
                      </label>
                      <Input
                        value={doc.registrationNumber}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, registrationNumber: e.target.value } : item
                            )
                          )
                        }
                        placeholder="e.g. MCI / State Reg"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Fee (INR, optional)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={doc.consultationFee}
                        onChange={(e) =>
                          setDoctors((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, consultationFee: e.target.value } : item
                            )
                          )
                        }
                        placeholder="e.g. 500"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Doctor Photo (optional)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {doc.photoUrl.trim() && (
                          <img
                            src={doc.photoUrl.trim()}
                            alt={doc.name || "Doctor"}
                            className="h-9 w-9 rounded-full border border-slate-200 object-cover shrink-0"
                          />
                        )}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const compressed = await fileToCompressedDataUrl(file);
                              setDoctors((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, photoUrl: compressed } : item
                                )
                              );
                            } catch (err) {
                              onSaved(err instanceof Error ? err.message : "Failed to load image");
                            }
                          }}
                          className="block flex-1 min-w-[160px] text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-200 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-slate-800 hover:file:bg-slate-300 cursor-pointer"
                        />
                        {doc.photoUrl.trim() && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setDoctors((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, photoUrl: "" } : item
                                )
                              )
                            }
                            className="h-7 px-2 text-[11px] text-rose-600"
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
