import { describe, it, expect } from "vitest";
import {
  assess,
  defaultProfile,
  normalizeArabic,
  safeSavings,
  shortfalls,
  validateDebit,
  installment,
  savingsOpportunity,
} from "@/lib/banking/engine";
import { beneficiaries, initialState } from "@/lib/banking/state";
import { bankingErrorMessage, bankingErrors } from "@/lib/banking/errors";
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
  it("uses recorded expenses and debts instead of a fixed savings forecast", () => {
    const state = structuredClone(initialState);
    state.balance = 10000;
    state.buffer = 1000;
    state.bills = [{ id: "bill", name: "bill", due: "2026-12-01", amount: 1000, paid: false }];
    state.profile.expenses = Object.fromEntries(
      Object.keys(defaultProfile.expenses).map((key) => [key, 0]),
    );
    state.profile.expenses["food"] = 1000;
    state.profile.bank = 500;
    state.profile.otherBank = 0;
    state.profile.employerLoan = 0;
    state.profile.familyLoan = 0;
    state.profile.otherLoan = 0;
    expect(savingsOpportunity(state)).toMatchObject({
      suggested: 6500,
      spending: 1500,
      upcoming: 1000,
    });
    state.profile.expenses["rent"] = 2000;
    expect(savingsOpportunity(state).suggested).toBe(4500);
  });
  it("does not invent savings when expense inputs are missing", () => {
    const state = structuredClone(initialState);
    delete state.profile.expenses["food"];
    expect(savingsOpportunity(state).suggested).toBeNull();
  });
  it("hides technical failure details", () => {
    expect(bankingErrorMessage(new Error("private SQL connection error"))).toBe(
      bankingErrors.unavailable,
    );
    expect(bankingErrorMessage(new Error(bankingErrors.insufficientBalance))).toBe(
      bankingErrors.insufficientBalance,
    );
  });
});
