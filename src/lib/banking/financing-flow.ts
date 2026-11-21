import { expenseFields, profileSchema, type FinancialProfile } from "./engine";
import { durationLimits } from "./scenarios";
import { assessProduct } from "./scenarios";
import type { Product } from "./catalog";

export type FinancingDraft = {
  profile: FinancialProfile;
  productId: string;
  purpose: string;
  contract: string;
  land: boolean;
  property: string;
  calculated: boolean;
  chosenMonths: number | null;
  wizardStep?: number;
  prefilled?: string[];
  assessment?: ReturnType<typeof assessProduct>;
};

export function financingErrors(draft: FinancingDraft, product: Product) {
  const errors: Record<string, string> = {};
  const parsed = profileSchema.safeParse(draft.profile);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors[issue.path.join(".")] = "أدخلي قيمة صحيحة ضمن النطاق المسموح.";
    }
  }
  if (
    draft.profile.requestedInstallment == null ||
    !Number.isFinite(draft.profile.requestedInstallment)
  ) {
    errors["requestedInstallment"] = "أدخلي القسط الشهري المطلوب؛ يمكن إدخال صفر.";
  }
  for (const [key] of expenseFields) {
    const value = draft.profile.expenses[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      errors[`expenses.${key}`] = "أدخلي المصروف الشهري؛ يمكن إدخال صفر.";
    }
  }
  const limits = durationLimits(product);
  if (limits && (draft.profile.months < limits.min || draft.profile.months > limits.max)) {
    errors["months"] = `اختاري مدة بين ${limits.min} و${limits.max} شهرًا.`;
  }
  if (product.existing && !draft.contract.trim()) errors["contract"] = "أدخلي تفاصيل العقد القائم.";
  return errors;
}

export function editFinancingDraft(
  draft: FinancingDraft,
  change: Partial<FinancingDraft>,
): FinancingDraft {
  const { assessment: _assessment, ...rest } = draft;
  return { ...rest, ...change, calculated: false, chosenMonths: null };
}

/** Read-only calculation is independent of customer-only ledger mutations. */
export function calculateFinancingDraft(draft: FinancingDraft, product: Product): FinancingDraft {
  const errors = financingErrors(draft, product);
  if (Object.keys(errors).length) throw new Error("يرجى استكمال الحقول المحددة قبل حساب الخيارات.");
  const assessment = assessProduct(draft.profile, product);
  if (!assessment.available) throw new Error("تعذر حساب التقييم. يرجى التحقق من البيانات المدخلة.");
  return { ...draft, assessment, calculated: true, chosenMonths: null };
}

export const wizardSteps = [
  "معلوماتك الوظيفية",
  "الدخل الشهري",
  "الالتزامات المالية",
  "المصاريف الشهرية",
  "مراجعة المعلومات",
] as const;

/** Maps a validation key to the wizard section that owns the field. */
export function stepOfField(key: string) {
  if (/^(basic|housing|transport|allowances|gross|net|extra)$/.test(key)) return 2;
  if (/^(bank|otherBank|employerLoan|familyLoan|otherLoan)$/.test(key)) return 3;
  if (key.startsWith("expenses.") || key === "oneTime") return 4;
  return 1;
}

export function stepErrors(errors: Record<string, string>, step: number) {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => stepOfField(k) === step));
}
