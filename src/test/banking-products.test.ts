import { describe, expect, it } from "vitest";
import { assessProduct } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
import { defaultProfile } from "@/lib/banking/engine";
const product = (id: string) => {
  const p = products.find((p) => p.id === id);
  if (!p) throw new Error("Missing product");
  return p;
};
describe("product-specific financing", () => {
  it("EV 50/50 fixes both payments at 50,000 for a 100,000 car", () => {
    const r = assessProduct(
      { ...defaultProfile, amount: 100000, months: 24, rate: 4.8, down: 0, balloon: 20 },
      product("auto-6"),
    );
    expect(r.down).toBe(50000);
    expect(r.final).toBe(50000);
    expect(r.financed).toBe(50000);
    expect(r.monthly).toBe(200);
    expect(r.cost).toBe(4800);
    expect(r.total).toBe(104800);
    expect(r.dbr).toBeCloseTo((1900 / 12000) * 100);
    expect(r.surplus).toBe(5100);
  });
  it("EV 50/50 has a genuinely zero monthly payment only at zero profit", () => {
    const r = assessProduct({ ...defaultProfile, amount: 100000, rate: 0 }, product("auto-6"));
    expect(r.monthly).toBe(0);
    expect(r.final).toBe(50000);
    expect(r.total).toBe(100000);
  });
  it("EV monthly leasing amortizes 80,000 with a 20,000 final payment", () => {
    const r = assessProduct(
      { ...defaultProfile, amount: 100000, down: 20000, balloon: 20, months: 60, rate: 0 },
      product("auto-5"),
    );
    expect(r.monthly).toBe(1000);
    expect(r.final).toBe(20000);
    expect(r.financed).toBe(80000);
    expect(r.total).toBe(100000);
  });
  it("positive profit monthly leasing uses the residual-value annuity", () => {
    const r = assessProduct(
      { ...defaultProfile, amount: 100000, down: 20000, balloon: 20, months: 60, rate: 4.8 },
      product("auto-5"),
    );
    expect(r.monthly).toBeCloseTo(1206.784521, 5);
    expect(r.total).toBeCloseTo(112407.0712, 3);
  });
  it("ownership refinancing amortizes the 50,000 outstanding payment, not the car", () => {
    const r = assessProduct(
      { ...defaultProfile, amount: 50000, months: 24, rate: 0, down: 50000, balloon: 50 },
      product("auto-4"),
    );
    expect(r.monthly).toBeCloseTo(50000 / 24);
    expect(r.financed).toBe(50000);
    expect(r.final).toBe(0);
    expect(r.down).toBe(0);
    expect(r.total).toBe(50000);
  });
});
