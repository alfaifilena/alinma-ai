import { describe, expect, it } from "vitest";
import {
  editFinancingDraft,
  calculateFinancingDraft,
  financingErrors,
  type FinancingDraft,
} from "@/lib/banking/financing-flow";
import { referencePresets } from "@/lib/banking/reference-presets";
import { products } from "@/lib/banking/catalog";
import { compareProducts, assessProduct } from "@/lib/banking/scenarios";

const product = products.find((item) => item.id === "personal-1");
if (!product) throw new Error("Missing test product");
const draft: FinancingDraft = {
  profile: { ...referencePresets.personal, months: 48 },
  productId: product.id,
  purpose: "شراء منزل",
  contract: "عقد تجريبي",
  property: "بيانات العقار",
  land: true,
  calculated: true,
  chosenMonths: 60,
};
describe("separate financing intake and results", () => {
  it("calculates a validated workflow without a customer-only server selection", () => {
    const calculated = calculateFinancingDraft(draft, product);
    expect(calculated.calculated).toBe(true);
    expect(calculated.assessment?.income).toBe(16500);
    expect(calculated.assessment?.monthly).toBe(referencePresets.personal.requestedInstallment);
    expect(calculated.chosenMonths).toBeNull();
    expect(calculated.profile).toEqual(draft.profile);
    expect(compareProducts(calculated.profile, product)).toHaveLength(3);
  });
  it("requires all assessment values before opening results", () => {
    expect(financingErrors(draft, product)).toEqual({});
    expect(
      financingErrors(
        { ...draft, profile: { ...draft.profile, requestedInstallment: null } },
        product,
      ),
    ).toHaveProperty("requestedInstallment");
    expect(
      financingErrors({ ...draft, profile: { ...draft.profile, amount: NaN } }, product),
    ).toHaveProperty("amount");
  });
  it("invalidates calculated results and chosen scenario on edits while preserving other intake", () => {
    const edited = editFinancingDraft(draft, { profile: { ...draft.profile, gross: 18000 } });
    expect(edited.calculated).toBe(false);
    expect(edited.chosenMonths).toBeNull();
    expect(edited.purpose).toBe("شراء منزل");
    expect(edited.contract).toBe("عقد تجريبي");
    expect(edited.property).toBe("بيانات العقار");
    expect(edited.land).toBe(true);
    const before = compareProducts(draft.profile, product);
    const after = compareProducts(edited.profile, product);
    expect(after).toHaveLength(3);
    expect(after[1]?.result.income).toBe(18000);
    expect(after[1]?.result.surplus).not.toBe(before[1]?.result.surplus);
    const selected = after[2];
    if (!selected) throw new Error("Missing long scenario");
    expect(selected.months).toBe(60);
    expect(assessProduct(selected.profile, product).dbr).toBe(selected.result.dbr);
  });
});
