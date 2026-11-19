import { products, type Product } from "./catalog";
import { assess, type FinancialProfile } from "./engine";
export function assessProduct(profile: FinancialProfile, product?: Product) {
  // EV 50/50 is fixed, unlike the configurable conventional two-payment plan.
  const p = product?.id === "auto-6" ? { ...profile, balloon: 50 } : profile;
  // The entered amount is the outstanding ownership payment, now amortized
  // as a new loan; do not reapply the original car's upfront/balloon amounts.
  if (product?.id === "auto-4") return assess({ ...p, down: 0, balloon: 0 });
  return assess(
    p,
    p.amount,
    p.months,
    product?.category === "auto",
    product?.calculator === "two-payment",
    product?.category === "estate",
  );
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
