import { products, type Product } from "./catalog";
import { assess, type FinancialProfile } from "./engine";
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
export function compareProducts(profile: FinancialProfile, selected: Product) {
  return products
    .filter((p) => p.category === selected.category && !p.deferral && !p.transfer)
    .map((product) => ({
      product,
      months: profile.months,
      result: assessProduct(profile, product),
    }));
}
