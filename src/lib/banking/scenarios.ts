import { type Product } from "./catalog";
import { assess, installment, type FinancialProfile } from "./engine";
export function assessProduct(profile: FinancialProfile, product?: Product) {
  const result = assess(profile);
  const unsupported = product?.category === "auto" || product?.deferral || product?.transfer;
  return {
    ...result,
    supported: !unsupported,
    pricingAvailable: false,
    reason: unsupported
      ? "الحساب الخاص بهذا المنتج غير متاح: يلزم نموذج التسعير ومدخلاته المعتمدة."
      : "تقييم القدرة وفق المرجع؛ المبلغ المطلوب ليس عرض تسعير. أدخلي القسط المطلوب من افتراضاتك أو العرض المقدم.",
  };
}
// Original HTML tenure controls: minimum one year, personal up to five
// years, real estate up to 25 years. No auto contract limits were supplied.
export function durationLimits(selected: Product) {
  if (selected.category === "auto" || selected.deferral || selected.transfer) return null;
  return { min: 12, max: selected.category === "estate" ? 300 : 60 };
}
export function compareProducts(
  profile: FinancialProfile,
  selected: Product,
  preferredMonths = profile.months,
) {
  const limits = durationLimits(selected);
  if (!limits || !Number.isInteger(preferredMonths)) return [];
  const middle = Math.min(limits.max - 12, Math.max(limits.min + 12, preferredMonths));
  const durations = [Math.max(limits.min, middle - 12), middle, Math.min(limits.max, middle + 12)];
  return durations.map((months, index) => {
    const calculable =
      Number.isFinite(profile.amount) &&
      profile.amount > 0 &&
      Number.isFinite(profile.rate) &&
      profile.rate >= 0;
    const monthly = calculable ? installment(profile.amount, months, profile.rate) : null;
    const scenarioProfile = { ...profile, months, requestedInstallment: monthly };
    const assessment = assessProduct(scenarioProfile, selected);
    const available = calculable && assessment.available;
    const total = available && monthly !== null ? monthly * months : null;
    return {
      product: selected,
      label: ["مدة قصيرة", "مدة متوسطة", "مدة طويلة"][index],
      months,
      profile: scenarioProfile,
      result: {
        ...assessment,
        monthly: available ? monthly : null,
        total,
        cost: total === null ? null : total - profile.amount,
        pricingAvailable: available,
      },
    };
  });
}
