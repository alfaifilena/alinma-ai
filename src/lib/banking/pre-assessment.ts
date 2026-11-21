import { estimatePrincipalFromInstallment, expenseFields, installment } from "./engine";
import { durationLimits } from "./scenarios";
import { products, type Product } from "./catalog";
import type { FinancingDraft } from "./financing-flow";

export type PreAnswers = {
  salary: number | null;
  bankInstallments: number | null;
  amount: number | null;
  months: number | null;
};

const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
/** Reads one explicit non-negative number from a chat answer; never guesses. */
export function parseAmount(text: string): number | null {
  const western = text
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/[٬,]/g, "")
    .replace(/٫/g, ".");
  if (/^\s*(لا|ما\s?عندي|مافي|ولا|صفر)(\s|$)/.test(western) && !/\d/.test(western)) return 0;
  const match = western.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  let value = Number(match[0]);
  if (/مليون/.test(western)) value *= 1_000_000;
  else if (/(ألف|الف|آلاف|الاف|k\b)/i.test(western)) value *= 1000;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export const needsDuration = (product: Product) => durationLimits(product) !== null;

/**
 * Preliminary view from the three conversational answers only, using the
 * reference DBR, capacity and amortization formulas. Expenses and non-bank
 * obligations are not known yet, so no eligibility or surplus is claimed.
 */
export function preliminaryAssessment(
  answers: PreAnswers,
  product: Product,
  rate: number,
  threshold: number,
) {
  const { salary, bankInstallments, amount, months } = answers;
  if (salary == null || bankInstallments == null || amount == null) return null;
  const limits = durationLimits(product);
  const monthly =
    limits && months != null && amount > 0 ? installment(amount, months, rate) : null;
  const commitments = bankInstallments + (monthly ?? 0);
  const dbr = salary > 0 ? (commitments / salary) * 100 : null;
  const capacity = Math.max(0, (salary * threshold) / 100 - commitments);
  const principal =
    months != null ? estimatePrincipalFromInstallment(capacity, rate, months) : null;
  const status =
    dbr === null
      ? "غير متاح — الراتب صفر"
      : monthly === null
        ? "يحتاج بيانات تسعير لهذا المنتج"
        : dbr > threshold
          ? "يتجاوز حد الاستقطاع مبدئيًا"
          : dbr > threshold * 0.88
            ? "قريب من الحد مبدئيًا"
            : "ضمن حد الاستقطاع مبدئيًا";
  return { monthly, dbr, capacity, principal, status, threshold, rate };
}

/** Prefills only what the customer said; every unknown stays blank (never zero). */
export function draftFromPreAssessment(
  draft: FinancingDraft,
  answers: PreAnswers,
  productId: string,
): FinancingDraft {
  const blank = Number.NaN;
  const monthly =
    answers.amount != null && answers.months != null && answers.amount > 0
      ? installment(answers.amount, answers.months, draft.profile.rate)
      : null;
  return {
    ...draft,
    productId,
    calculated: false,
    chosenMonths: null,
    wizardStep: 1,
    prefilled: ["gross", "bank", "amount", ...(answers.months != null ? ["months"] : [])],
    profile: {
      ...draft.profile,
      basic: blank,
      housing: blank,
      transport: blank,
      allowances: blank,
      gross: answers.salary ?? blank,
      net: blank,
      extra: blank,
      employerLoan: blank,
      familyLoan: blank,
      otherLoan: blank,
      bank: answers.bankInstallments ?? blank,
      otherBank: blank,
      oneTime: blank,
      expenses: Object.fromEntries(expenseFields.map(([k]) => [k, blank])),
      amount: answers.amount ?? blank,
      months: answers.months ?? draft.profile.months,
      requestedInstallment: supportedId(productId) ? monthly : null,
    },
  };
}
function supportedId(id: string) {
  const product = products.find((item) => item.id === id);
  return !!product && durationLimits(product) !== null;
}
