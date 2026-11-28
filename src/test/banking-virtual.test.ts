import { describe, it, expect } from "vitest";
import { initialState, stateSchema } from "@/lib/banking/state";
import { executeVirtual, switchAccount } from "@/lib/banking/virtual";
import { compareProducts } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
import { bankingErrors } from "@/lib/banking/errors";
const fresh = () => structuredClone(initialState);
const pending = (
  s: ReturnType<typeof fresh>,
  kind: "transfer" | "bill" | "save" | "protect",
  amount: number,
  destination = "b1",
) => {
  s.pending = {
    id: "operation-1",
    kind,
    amount,
    destination: kind === "save" ? "savings" : kind === "protect" ? "current" : destination,
    label: "تجربة",
    createdAt: "2026-11-19T00:00:00.000Z",
    expiresAt: "2026-11-19T00:05:00.000Z",
  };
};
describe("confirmed fictional banking", () => {
  it("revalidates beneficiaries during execution before touching the ledger", () => {
    const s = fresh();
    pending(s, "transfer", 500, "unknown");
    const before = structuredClone(s);
    expect(() => executeVirtual(s, "operation-1", "2026-11-19")).toThrow(bankingErrors.beneficiary);
    expect(s).toEqual(before);
  });
  it("rejects an already-paid bill at execution even with an insufficient balance", () => {
    const s = fresh();
    pending(s, "bill", 345.8, "electric");
    const bill = s.bills[0];
    if (!bill) throw new Error("missing bill");
    bill.paid = true;
    s.balance = 0;
    const before = structuredClone(s);
    expect(() => executeVirtual(s, "operation-1", "2026-11-19")).toThrow(bankingErrors.paidBill);
    expect(s).toEqual(before);
  });
  it("rejects a repeated card-state change with a different id", () => {
    const s = fresh();
    s.cardFrozen = true;
    s.pending = {
      id: "card",
      kind: "card",
      amount: 0,
      destination: "3835",
      label: "بطاقة",
      cardFrozen: true,
      expiresAt: "2026-11-19T00:05:00.000Z",
    };
    const before = structuredClone(s);
    expect(() => executeVirtual(s, "card", "2026-11-19")).toThrow(bankingErrors.card);
    expect(s).toEqual(before);
  });
  it("5000 minus a confirmed 500 transfer is 4500", () => {
    const s = fresh();
    s.balance = 5000;
    pending(s, "transfer", 500);
    executeVirtual(s, "operation-1", "2026-11-19T00:01:00.000Z");
    expect(stateSchema.parse(JSON.parse(JSON.stringify(s))).balance).toBe(4500);
  });
  it("valid confirmation survives normal navigation time and serialization", () => {
    const s = fresh();
    pending(s, "transfer", 500);
    const restored = stateSchema.parse(JSON.parse(JSON.stringify(s)));
    executeVirtual(restored, "operation-1", "2026-11-19T00:04:59.999Z");
    expect(restored.balance).toBe(24080.75);
  });
  it("genuine expiry rejects execution without moving money", () => {
    const s = fresh();
    pending(s, "transfer", 500);
    expect(() => executeVirtual(s, "operation-1", "2026-11-19T00:05:00.000Z")).toThrow(
      "انتهت صلاحية التأكيد",
    );
    expect(s.balance).toBe(24580.75);
    expect(s.transactions).toHaveLength(4);
  });
  it("legacy timestamp-less confirmations require regeneration", () => {
    const s = fresh();
    pending(s, "transfer", 500);
    if (s.pending) delete s.pending.expiresAt;
    expect(() => executeVirtual(s, "operation-1", "2026-11-19")).toThrow("انتهت صلاحية التأكيد");
  });
  it("freezes and unfreezes only after confirmation, idempotently", () => {
    const s = fresh();
    s.pending = {
      id: "freeze",
      kind: "card",
      amount: 0,
      destination: "3835",
      label: "بطاقة",
      cardFrozen: true,
      expiresAt: "2026-11-19T00:05:00.000Z",
    };
    expect(s.cardFrozen).toBe(false);
    executeVirtual(s, "freeze", "2026-11-19");
    expect(s.cardFrozen).toBe(true);
    expect(executeVirtual(s, "freeze", "2026-11-19")).toBe(false);
    s.pending = {
      id: "unfreeze",
      kind: "card",
      amount: 0,
      destination: "3835",
      label: "بطاقة",
      cardFrozen: false,
      expiresAt: "2026-11-19T00:05:00.000Z",
    };
    executeVirtual(s, "unfreeze", "2026-11-19");
    expect(s.cardFrozen).toBe(false);
    expect(s.balance).toBe(24580.75);
  });
  it("does not move money before confirmation", () => {
    const s = fresh();
    pending(s, "transfer", 500);
    expect(s.balance).toBe(24580.75);
    expect(s.transactions).toHaveLength(4);
  });
  it("debits sender and credits demo recipient together and survives serialization", () => {
    const s = fresh();
    pending(s, "transfer", 500, "demo-B");
    executeVirtual(s, "operation-1", "2026-11-19");
    const restored = stateSchema.parse(JSON.parse(JSON.stringify(s)));
    expect(restored.balance).toBe(24080.75);
    switchAccount(restored, "B");
    expect(restored.balance).toBe(18900);
    expect(restored.transactions[0]?.amount).toBe(500);
    switchAccount(restored, "A");
    expect(restored.balance).toBe(24080.75);
  });
  it("never executes a confirmed transfer twice", () => {
    const s = fresh();
    pending(s, "transfer", 500);
    executeVirtual(s, "operation-1", "2026-11-19");
    expect(executeVirtual(s, "operation-1", "2026-11-19")).toBe(false);
    expect(s.balance).toBe(24080.75);
    expect(s.transactions).toHaveLength(5);
  });
  it("rejects insufficient balance without changing either account", () => {
    const s = fresh();
    pending(s, "transfer", 30000, "demo-B");
    expect(() => executeVirtual(s, "operation-1", "2026-11-19")).toThrow();
    expect(s.balance).toBe(24580.75);
    expect(s.accounts).toEqual({});
  });
  it("marks paid bills and debits their exact amount", () => {
    const s = fresh();
    pending(s, "bill", 345.8, "electric");
    executeVirtual(s, "operation-1", "2026-11-19");
    expect(s.balance).toBe(24234.95);
    expect(s.bills[0]?.paid).toBe(true);
  });
  it("moves savings rather than losing virtual money", () => {
    const s = fresh();
    pending(s, "save", 250);
    executeVirtual(s, "operation-1", "2026-11-19");
    expect(s.balance).toBe(24330.75);
    expect(s.savings).toBe(7750);
  });
  it("payment protection moves savings to current account", () => {
    const s = fresh();
    switchAccount(s, "C");
    pending(s, "protect", 1425.8);
    executeVirtual(s, "operation-1", "2026-11-19");
    expect(s.balance).toBe(2575.8);
    expect(s.savings).toBe(6074.2);
  });
  it("does not generate unsupported auto durations", () => {
    const product = products.find((p) => p.id === "auto-1");
    if (!product) throw new Error("product missing");
    const scenarios = compareProducts({ ...initialState.profile, months: 48 }, product);
    expect(scenarios).toHaveLength(0);
  });
  it("retains selected financing product on switching and serialization", () => {
    const s = fresh();
    s.selectedProduct = "auto-2";
    switchAccount(s, "B");
    switchAccount(s, "A");
    expect(stateSchema.parse(JSON.parse(JSON.stringify(s))).selectedProduct).toBe("auto-2");
  });
});
