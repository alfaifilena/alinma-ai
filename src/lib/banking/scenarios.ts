import { products, type Product } from "./catalog";
import { assess, type FinancialProfile } from "./engine";
export function compareProducts(profile: FinancialProfile, selected: Product) {
  return products
    .filter((p) => p.category === selected.category && !p.deferral && !p.transfer)
    .map((product) => ({
      product,
      months: profile.months,
      result: assess(
        profile,
        profile.amount,
        profile.months,
        product.category === "auto",
        product.calculator === "two-payment",
        product.category === "estate",
      ),
    }));
}
