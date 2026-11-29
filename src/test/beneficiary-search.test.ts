import { describe, expect, it } from "vitest";
import { searchBeneficiaries, transferBeneficiaryName } from "@/lib/banking/beneficiary-search";
import { beneficiaries } from "@/lib/banking/state";

describe("shared Arabic beneficiary search", () => {
  it("extracts Muhammad without treating 500 SAR as a name", () => {
    expect(transferBeneficiaryName("حوّل 500 ريال لمحمد")).toBe("محمد");
    expect(transferBeneficiaryName("حوّل لمحمد أحمد 500 ريال")).toBe("محمد احمد");
    expect(transferBeneficiaryName("حول 500 إلى نورة العتيبي")).toBe("نورة العتيبي");
    expect(transferBeneficiaryName("حول 500 ريال")).toBe("");
    expect(transferBeneficiaryName("لينا الفيفي")).toBe("");
  });
  it("shows exactly three Muhammad accounts without unrelated people", () => {
    expect(searchBeneficiaries(beneficiaries, transferBeneficiaryName("حوّل لمحمد")).map((b) => b.id)).toEqual(["b1", "b2", "b3"]);
  });
  it("selects a unique exact full name only when one account matches", () => {
    expect(searchBeneficiaries(beneficiaries.filter((b) => b.id !== "b2"), "محمد أحمد").map((b) => b.id)).toEqual(["b1"]);
  });
  it("keeps the two Muhammad Ahmad accounts separate", () => {
    expect(searchBeneficiaries(beneficiaries, "محمد أحمد").map((b) => b.id)).toEqual(["b1", "b2"]);
  });
  it("supports partial names and normalized spelling without unrelated substring matches", () => {
    expect(searchBeneficiaries(beneficiaries, "محم").map((b) => b.id)).toEqual(["b1", "b2", "b3"]);
    expect(searchBeneficiaries(beneficiaries, "مُحَمَّـد إحمَد").map((b) => b.id)).toEqual(["b1", "b2"]);
    expect(searchBeneficiaries(beneficiaries, "حمد")).toEqual([]);
  });
  it("returns no accounts for a nonexistent name or mixed identities", () => {
    expect(searchBeneficiaries(beneficiaries, "عبدالرحمن سعيد")).toEqual([]);
    expect(searchBeneficiaries(beneficiaries, "محمد سارة")).toEqual([]);
  });
});