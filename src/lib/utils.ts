import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "N/A";
  if (amount === 0) return "Free";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Calculate Haversine distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface SimpleHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export function isBusinessOpenNow(hours: SimpleHour[]): {
  isOpen: boolean;
  label: string;
} {
  if (!hours || hours.length === 0) {
    return { isOpen: false, label: "Hours not listed" };
  }

  // Use Asia/Kolkata timezone for Indian healthcare directory
  const now = new Date();
  const istString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const istDate = new Date(istString);
  const day = istDate.getDay();
  const currentMinutes = istDate.getHours() * 60 + istDate.getMinutes();

  const today = hours.find((h) => h.dayOfWeek === day);
  if (!today || today.isClosed) {
    return { isOpen: false, label: "Closed today" };
  }

  const [openH, openM] = today.openTime.split(":").map(Number);
  const [closeH, closeM] = today.closeTime.split(":").map(Number);
  const openMins = openH * 60 + openM;
  const closeMins = closeH * 60 + closeM;

  if (currentMinutes >= openMins && currentMinutes <= closeMins) {
    return { isOpen: true, label: `Open until ${today.closeTime}` };
  }
  return { isOpen: false, label: `Opens at ${today.openTime}` };
}

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function parseGoogleMapsCoords(
  input: string | null | undefined
): { latitude: number; longitude: number } | null {
  if (!input) return null;
  // Matches @22.528,88.3659 or ?q=22.528,88.3659 or ll=22.528,88.3659
  const match = input.match(/(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  ) {
    return { latitude, longitude };
  }
  return null;
}

export function getGoogleMapsUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  query: string;
}): string {
  if (params.latitude != null && params.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${params.latitude},${params.longitude}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(params.query)}`;
}

export function getGoogleMapsEmbedUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  query: string;
}): string {
  const q =
    params.latitude != null && params.longitude != null
      ? `${params.latitude},${params.longitude}`
      : params.query;
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`;
}

export const BIHAR_DISTRICTS = [
  "Araria",
  "Arwal",
  "Aurangabad",
  "Banka",
  "Begusarai",
  "Bhagalpur",
  "Bhojpur",
  "Buxar",
  "Darbhanga",
  "East Champaran",
  "Gaya",
  "Gopalganj",
  "Jamui",
  "Jehanabad",
  "Kaimur",
  "Katihar",
  "Khagaria",
  "Kishanganj",
  "Lakhisarai",
  "Madhepura",
  "Madhubani",
  "Munger",
  "Muzaffarpur",
  "Nalanda",
  "Nawada",
  "Patna",
  "Purnia",
  "Rohtas",
  "Saharsa",
  "Samastipur",
  "Saran",
  "Sheikhpura",
  "Sheohar",
  "Sitamarhi",
  "Siwan",
  "Supaul",
  "Vaishali",
  "West Champaran",
] as const;

const BOOKING_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateAlphanumericCode(length = 5): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += BOOKING_ALPHABET[Math.floor(Math.random() * BOOKING_ALPHABET.length)];
  }
  return code;
}
