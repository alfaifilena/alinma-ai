import { describe, expect, it } from "vitest";
import { products } from "@/lib/banking/catalog";
import { installment, defaultProfile } from "@/lib/banking/engine";
import {
  draftFromPreAssessment,
  parseAmount,
  preliminaryAssessment,
} from "@/lib/banking/pre-assessment";
import { financingErrors, stepErrors, type FinancingDraft } from "@/lib/banking/financing-flow";

const personal = products.find((p) => p.id === "personal-1")!;
const auto = products.find((p) => p.id.startsWith("auto-"))!;
const base: FinancingDraft = {
  profile: defaultProfile,
  productId: "personal-1",
  purpose: "",
  contract: "",
  land: false,
  property: "",
  calculated: true,
  chosenMonths: 36,
};

describe("conversational pre-assessment", () => {
  it.each(["حول -500 إلى محمد", "حول −٥٠٠ إلى محمد"])(
    "does not turn a negative chat amount into a positive transfer: %s",
    (text) => {
      expect(parseAmount(text)).toBeNull();
    },
  );
  it("reads explicit amounts only", () => {
    expect(parseAmount("راتبي ١٥٠٠٠")).toBe(15000);
    expect(parseAmount("120 ألف")).toBe(120000);
    expect(parseAmount("ما عندي")).toBe(0);
    expect(parseAmount("ما أدري")).toBeNull();
  });
  it("uses the reference amortization and DBR formula", () => {
    const r = preliminaryAssessment(
      { salary: 15000, bankInstallments: 1000, amount: 100000, months: 48 },
      personal,
      4.5,
      33.3,
    )!;
    const m = installment(100000, 48, 4.5);
    expect(r.monthly).toBeCloseTo(m, 6);
    expect(r.dbr).toBeCloseTo(((1000 + m) / 15000) * 100, 6);
  });
  it("never prices unsupported products", () => {
    const r = preliminaryAssessment(
      { salary: 15000, bankInstallments: 0, amount: 100000, months: null },
      auto,
      4.5,
      33.3,
    )!;
    expect(r.monthly).toBeNull();
  });
  it("prefills only answered fields and leaves the rest blank, not zero", () => {
    const d = draftFromPreAssessment(
      base,
      { salary: 15000, bankInstallments: 900, amount: 80000, months: 36 },
      "personal-1",
    );
    expect(d.profile.gross).toBe(15000);
    expect(d.profile.bank).toBe(900);
    expect(d.calculated).toBe(false);
    expect(Number.isNaN(d.profile.net)).toBe(true);
    expect(Number.isNaN(d.profile.expenses["food"])).toBe(true);
    const errs = financingErrors(d, personal);
    expect(Object.keys(stepErrors(errs, 2))).toContain("net");
    expect(Object.keys(stepErrors(errs, 4))).toContain("expenses.food");
    expect(stepErrors(errs, 2)).not.toHaveProperty("gross");
  });
});
