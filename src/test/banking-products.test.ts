import { describe, expect, it } from "vitest";
import { assessProduct, compareProducts } from "@/lib/banking/scenarios";
import { assess, installment, estimatePrincipalFromInstallment } from "@/lib/banking/engine";
import { products } from "@/lib/banking/catalog";
import { referencePresets } from "@/lib/banking/reference-presets";
describe("supported reference calculations", () => {
  it.each(products.filter((p) => p.category === "auto" || p.deferral || p.transfer))(
    "does not invent pricing for $id",
    (product) => {
      const result = assessProduct(referencePresets.personal, product);
      expect(result.supported).toBe(false);
      expect(result.final).toBeNull();
      expect(result.total).toBeNull();
      expect(result.cost).toBeNull();
    },
  );
  it("compares exactly three durations for the same product and amount", () => {
    const selected = products.find((p) => p.id === "personal-1");
    if (!selected) throw new Error("missing product");
    const results = compareProducts({ ...referencePresets.personal, months: 48 }, selected);
    expect(results.map((r) => r.months)).toEqual([36, 48, 60]);
    for (const result of results) {
      expect(result.product.id).toBe("personal-1");
      expect(result.profile.amount).toBe(referencePresets.personal.amount);
      expect(result.profile.rate).toBe(4.5);
      expect(result.result.monthly).toBeCloseTo(
        installment(referencePresets.personal.amount, result.months, 4.5),
      );
      expect(result.result.dbr).toBe(assess(result.profile).dbr);
      expect(result.result.surplus).toBe(assess(result.profile).surplus);
      expect(
        estimatePrincipalFromInstallment(result.result.monthly ?? 0, 4.5, result.months),
      ).toBeCloseTo(referencePresets.personal.amount);
      expect(result.result.total).toBeCloseTo((result.result.monthly ?? 0) * result.months);
      expect(result.result.cost).toBeCloseTo(
        (result.result.total ?? 0) - referencePresets.personal.amount,
      );
    }
    expect(results[0]?.result.monthly ?? 0).toBeGreaterThan(results[1]?.result.monthly ?? 0);
    expect(results[1]?.result.monthly ?? 0).toBeGreaterThan(results[2]?.result.monthly ?? 0);
  });
  it("stays within personal limits at both boundaries", () => {
    const selected = products.find((p) => p.id === "personal-1");
    if (!selected) throw new Error("missing product");
    expect(
      compareProducts({ ...referencePresets.personal, months: 12 }, selected).map((s) => s.months),
    ).toEqual([12, 24, 36]);
    expect(
      compareProducts({ ...referencePresets.personal, months: 60 }, selected).map((s) => s.months),
    ).toEqual([36, 48, 60]);
  });
  it("keeps the selected estate duration in the middle within 25 years", () => {
    const selected = products.find((p) => p.id === "estate-3");
    if (!selected) throw new Error("missing product");
    expect(compareProducts(referencePresets.realEstate, selected).map((s) => s.months)).toEqual([
      228, 240, 252,
    ]);
    expect(
      compareProducts({ ...referencePresets.realEstate, months: 300 }, selected).map(
        (s) => s.months,
      ),
    ).toEqual([276, 288, 300]);
  });
  it("does not turn missing amount or rate into numeric scenario outputs", () => {
    const selected = products.find((p) => p.id === "personal-1");
    if (!selected) throw new Error("missing product");
    for (const profile of [
      { ...referencePresets.personal, amount: NaN },
      { ...referencePresets.personal, rate: NaN },
    ])
      for (const s of compareProducts(profile, selected)) {
        expect(s.result.monthly).toBeNull();
        expect(s.result.total).toBeNull();
      }
  });
});
