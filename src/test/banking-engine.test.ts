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
  it("estate down payment reduces financed amount", () =>
    expect(
      assess({ ...defaultProfile, rate: 0, down: 20000 }, 100000, 60, false, false, true).monthly,
    ).toBeCloseTo(80000 / 60));
  it("two payment defaults to equal down and final", () => {
    const r = assess(
      { ...defaultProfile, amount: 120000, down: 0, balloon: 0 },
      120000,
      24,
      true,
      true,
    );
    expect(r.final).toBe(60000);
    expect(r.down).toBe(60000);
    expect(r.monthly).toBe(225);
  });
  it("adds salary components without counting allowances twice", () =>
    expect(assess(defaultProfile).gross).toBe(13000));
  it("excludes unverified extra income", () => expect(assess(defaultProfile).income).toBe(12000));
  it("includes verified additional income", () =>
    expect(assess({ ...defaultProfile, extraVerified: true }).income).toBe(13000));
  it("counts proposed installment once in DBR", () => {
    const r = assess(defaultProfile);
    expect(r.dbr).toBeCloseTo(((1700 + r.monthly) / 12000) * 100);
  });
  it("capacity does not subtract proposed installment", () =>
    expect(assess(defaultProfile).capacity).toBeCloseTo(2296));
  it("uses all eleven monthly expense categories", () =>
    expect(
      assess({
        ...defaultProfile,
        expenses: Object.fromEntries(
          [
            "food",
            "rent",
            "domestic",
            "education",
            "health",
            "transport",
            "telecom",
            "insurance",
            "other",
            "future",
            "abroad",
          ].map((k) => [k, 100]),
        ),
      }).living,
    ).toBe(1100));
  it("zero income is incomplete rather than eligible", () =>
    expect(assess({ ...defaultProfile, net: 0 }).status).toBe("بيانات غير مكتملة"));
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
  it("zero rate repayment is correct", () => expect(installment(120000, 60, 0, 24000)).toBe(1600));
  it("auto final payment is prominent in result", () =>
    expect(
      assess({ ...defaultProfile, amount: 120000, down: 24000, balloon: 20 }, 120000, 60, true)
        .final,
    ).toBe(24000));
});
