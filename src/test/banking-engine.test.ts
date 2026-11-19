import { describe, it, expect } from "vitest";
import {
  assess,
  defaultProfile,
  normalizeArabic,
  safeSavings,
  shortfalls,
  validateDebit,
  installment,
} from "@/lib/banking/engine";
import { beneficiaries } from "@/lib/banking/state";
import { products, categories } from "@/lib/banking/catalog";
describe("banking financial rules", () => {
  it("no unsafe savings", () => expect(safeSavings(500, 1000, 100, 300)).toBe(0));
  it("shortfall includes prior payments and reserved expenses", () =>
    expect(
      shortfalls(
        1150,
        [
          { amount: 345.8, due: "2026-11-22", paid: false },
          { amount: 230, due: "2026-11-25", paid: false },
          { amount: 1500, due: "2026-11-27", paid: false },
        ],
        500,
      )[2]?.shortfall,
    ).toBeCloseTo(1425.8));
  it("rejects zero transfers", () => expect(() => validateDebit(1000, 0)).toThrow());
  it("rejects negative transfers", () => expect(() => validateDebit(1000, -10)).toThrow());
  it("rejects insufficient balance", () => expect(() => validateDebit(400, 500)).toThrow());
  it("deducts exactly 500", () => expect(validateDebit(24580.75, 500)).toBe(24080.75));
  it("normalizes Arabic and preserves duplicate unique accounts", () =>
    expect(
      beneficiaries
        .filter((b) => normalizeArabic(b.name).includes(normalizeArabic("مُحَمَّد")))
        .map((b) => b.id),
    ).toEqual(["b1", "b2", "b3"]));
  it("exactly three financing categories", () => expect(categories).toHaveLength(3));
  it("contains all 22 requested products", () => expect(products).toHaveLength(22));
  it("zero rate repayment is correct", () => expect(installment(120000, 60, 0)).toBe(2000));
});
