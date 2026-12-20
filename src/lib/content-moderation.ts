export interface BlocklistEntry {
  phrase: string;
  language: "en" | "hi";
  category: string;
}

export const DEFAULT_CONTENT_BLOCKLIST: BlocklistEntry[] = [
  { phrase: "guaranteed cure", language: "en", category: "Guaranteed Cure" },
  { phrase: "100% cure", language: "en", category: "Guaranteed Cure" },
  { phrase: "100% success", language: "en", category: "Guaranteed Cure" },
  { phrase: "permanent cure", language: "en", category: "Guaranteed Cure" },
  { phrase: "no side effects", language: "en", category: "Unverified Safety Claim" },
  { phrase: "zero side effects", language: "en", category: "Unverified Safety Claim" },
  { phrase: "miracle cure", language: "en", category: "Miracle / Secret Claim" },
  { phrase: "miracle", language: "en", category: "Miracle / Secret Claim" },
  { phrase: "secret treatment", language: "en", category: "Miracle / Secret Claim" },
  { phrase: "before and after", language: "en", category: "Misleading Before/After" },
  { phrase: "best doctor in", language: "en", category: "Superiority Claim" },
  { phrase: "number 1 doctor", language: "en", category: "Superiority Claim" },
  { phrase: "#1 doctor", language: "en", category: "Superiority Claim" },
  { phrase: "cheaper than", language: "en", category: "Price Comparison" },
  { phrase: "गारंटीड इलाज", language: "hi", category: "Guaranteed Cure" },
  { phrase: "100% इलाज", language: "hi", category: "Guaranteed Cure" },
  { phrase: "100% सफलता", language: "hi", category: "Guaranteed Cure" },
  { phrase: "पक्का इलाज", language: "hi", category: "Guaranteed Cure" },
  { phrase: "स्थायी इलाज", language: "hi", category: "Guaranteed Cure" },
  { phrase: "बिना साइड इफेक्ट", language: "hi", category: "Unverified Safety Claim" },
  { phrase: "कोई साइड इफेक्ट नहीं", language: "hi", category: "Unverified Safety Claim" },
  { phrase: "चमत्कारी", language: "hi", category: "Miracle / Secret Claim" },
  { phrase: "गुप्त इलाज", language: "hi", category: "Miracle / Secret Claim" },
  { phrase: "सबसे अच्छा डॉक्टर", language: "hi", category: "Superiority Claim" },
];

export function normalizeBlocklist(raw: unknown): BlocklistEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_CONTENT_BLOCKLIST;
  }
  const parsed: BlocklistEntry[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && "phrase" in item) {
      const phrase = String((item as { phrase: unknown }).phrase || "").trim();
      if (!phrase) continue;
      const language = (item as { language?: unknown }).language === "hi" ? "hi" : "en";
      const category = String((item as { category?: unknown }).category || "Restricted Claim").trim();
      parsed.push({ phrase, language, category });
    } else if (typeof item === "string" && item.trim()) {
      parsed.push({ phrase: item.trim(), language: "en", category: "Restricted Claim" });
    }
  }
  return parsed.length > 0 ? parsed : DEFAULT_CONTENT_BLOCKLIST;
}

export function scanTextForBlockedPhrases(
  texts: Array<string | null | undefined>,
  blocklist: BlocklistEntry[] = DEFAULT_CONTENT_BLOCKLIST
): { flagged: boolean; matches: string[] } {
  const combined = texts
    .filter((t): t is string => Boolean(t && t.trim()))
    .join(" \n ")
    .toLowerCase();

  if (!combined) {
    return { flagged: false, matches: [] };
  }

  const matched = new Set<string>();
  for (const entry of blocklist) {
    const needle = entry.phrase.trim().toLowerCase();
    if (needle && combined.includes(needle)) {
      matched.add(entry.phrase.trim());
    }
  }

  return {
    flagged: matched.size > 0,
    matches: Array.from(matched),
  };
}
