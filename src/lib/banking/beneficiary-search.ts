import { normalizeArabic } from "./engine";
import type { beneficiaries } from "./state";

type Beneficiary = (typeof beneficiaries)[number];
const nameText = (text: string) => normalizeArabic(text).replace(/ـ/g, "").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();

/** Extract only an explicitly addressed name; amounts and currency are not names. */
export function transferBeneficiaryName(text: string) {
  const normalized = normalizeArabic(text);
  const addressed = normalized.match(/(?:^|\s)(?:الي|الى|إلى|لـ)\s*(.+)$/u)
    ?? (/حول|تحويل/u.test(normalized) ? normalized.match(/(?:^|\s)ل(?!ي\s|ي$)([\p{L}].*)$/u) : null);
  const name = addressed?.[1];
  if (!name) return "";
  return nameText(name.replace(/[\d٠-٩۰-۹]+(?:[.,٫٬][\d٠-٩۰-۹]+)*/gu, " ").replace(/(?:^|\s)(?:ريال|ريالا|ر\.س|من|حساب|الحساب|الجاري|بمبلغ|مبلغ)(?:\s|$).*$/u, ""));
}

/** Prefer exact identities, but always retain distinct matching accounts. */
export function searchBeneficiaries<T extends Beneficiary>(available: readonly T[], query: string): T[] {
  const normalized = nameText(query);
  if (!normalized) return [...available];
  const exact = available.filter((b) => nameText(b.name) === normalized || (b.nickname && nameText(b.nickname) === normalized));
  if (exact.length) return exact;
  const tokens = normalized.split(" ");
  return available.filter((b) => [b.name, b.nickname].some((name) => {
    const words = nameText(name).split(" ");
    return words.some((_, start) => tokens.every((token, index) => words[start + index]?.startsWith(token)));
  }));
}