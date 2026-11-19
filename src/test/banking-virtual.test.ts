import { describe, it, expect } from "vitest";
import { initialState, stateSchema } from "@/lib/banking/state";
import { executeVirtual, switchAccount } from "@/lib/banking/virtual";
import { compareProducts } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
const fresh = () => structuredClone(initialState);
const pending = (
  s: ReturnType<typeof fresh>,
  kind: "transfer" | "bill" | "save" | "protect",
  amount: number,
  destination = "b1",
) => {
  s.pending = { id: "operation-1", kind, amount, destination, label: "تجربة" };
};
describe("confirmed fictional banking", () => {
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
  it("keeps the selected duration across every compared product", () => {
    const product = products.find((p) => p.id === "auto-1");
    if (!product) throw new Error("product missing");
    const scenarios = compareProducts({ ...initialState.profile, months: 48 }, product);
    expect(scenarios).toHaveLength(5);
    for (const scenario of scenarios) expect(scenario.months).toBe(48);
  });
  it("retains selected financing product on switching and serialization", () => {
    const s = fresh();
    s.selectedProduct = "auto-2";
    switchAccount(s, "B");
    switchAccount(s, "A");
    expect(stateSchema.parse(JSON.parse(JSON.stringify(s))).selectedProduct).toBe("auto-2");
  });
});
