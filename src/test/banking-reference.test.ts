import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
  assess,
  estimatePrincipalFromInstallment,
  installment,
  type FinancialProfile,
} from "@/lib/banking/engine";
import { referencePresets } from "@/lib/banking/reference-presets";
const html = readFileSync("src/test/fixtures/original-income-calculator.html", "utf8");
function original(p: FinancialProfile) {
  // Execute the original, unmodified calculator script against its own DOM.
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const script = [...dom.window.document.scripts].find((s) =>
    s.textContent?.includes("function recalculate()"),
  )?.textContent;
  if (!script) throw new Error("Original calculator script missing");
  dom.window.eval(script);
  dom.window.document.dispatchEvent(new dom.window.Event("DOMContentLoaded"));
  const map: Record<string, number> = {
    "gross-salary": p.gross,
    "salary-after-gosi": p.net,
    "other-income": p.extra,
    "employer-loan": p.employerLoan,
    "family-loan": p.familyLoan,
    "other-nonbank": p.otherLoan,
    "existing-bank-debt": p.bank + p.otherBank,
    "requested-installment": p.requestedInstallment ?? 0,
    "max-dbr-slider": p.threshold,
    "tenure-slider": p.months / 12,
    "rate-slider": p.rate,
    ...Object.fromEntries(Object.entries(p.expenses).map(([k, v]) => ["exp-" + k, v])),
  };
  for (const [id, value] of Object.entries(map)) {
    const input = dom.window.document.getElementById(id) as HTMLInputElement | null;
    if (!input) throw new Error("Missing original input " + id);
    input.value = String(value);
  }
  dom.window.document.getElementById("gross-salary")?.dispatchEvent(new dom.window.Event("input"));
  const text = (id: string) => dom.window.document.getElementById(id)?.textContent ?? "";
  const num = (id: string) => Number(text(id).replace(/[^0-9.-]/g, ""));
  const result = {
    income: num("val-sum-income"),
    living: num("val-sum-living"),
    nonBank: num("val-sum-nonbank"),
    totalBankDebt: num("val-sum-debt"),
    surplus: num("val-net-surplus"),
    capacity: num("val-max-installment"),
    principal: num("val-est-principal"),
    dbr: parseFloat(text("val-dbr-ratio")),
    status: text("eligibility-badge-title"),
  };
  dom.window.close();
  return result;
}
const cases: [string, FinancialProfile][] = [
  ["original personal preset", referencePresets.personal],
  ["original real-estate preset", referencePresets.realEstate],
  ["zero income with commitments", { ...referencePresets.personal, gross: 0, extra: 0, net: 0 }],
  ["changed income", { ...referencePresets.personal, gross: 21000, extra: 750 }],
  ["changed obligations", { ...referencePresets.personal, bank: 2900, otherLoan: 600 }],
  ["changed duration", { ...referencePresets.personal, months: 48 }],
  ["changed rate", { ...referencePresets.personal, rate: 6.25 }],
  [
    "negative surplus within threshold",
    {
      ...referencePresets.personal,
      expenses: { ...referencePresets.personal.expenses, food: 12000 },
      requestedInstallment: 100,
    },
  ],
];
describe("parity with actual original HTML", () => {
  it.each(cases)("%s", (name, p) => {
    const expected = original(p),
      actual = assess(p);
    for (const key of [
      "income",
      "living",
      "nonBank",
      "totalBankDebt",
      "surplus",
      "capacity",
      "principal",
    ] as const)
      expect(Math.round(actual[key] ?? NaN), key).toBe(expected[key]);
    expect(Number(actual.dbr?.toFixed(1))).toBe(expected.dbr);
    const status = {
      Eligible: "مؤهل للتمويل",
      "Borderline / Tight Surplus": "حدي / فائض محدود",
      "Exceeds Threshold": "يتجاوز الحد المسموح",
    };
    expect(actual.status).toBe(status[expected.status as keyof typeof status]);
  });
  it("personal preset matches exact unrounded capacity and principal", () => {
    const r = assess(referencePresets.personal);
    expect(r.income).toBe(16500);
    expect(r.surplus).toBe(3200);
    expect(r.capacity).toBe(494.5);
    expect(r.dbr).toBeCloseTo(30.303030303);
    expect(r.principal).toBeCloseTo(26524.673584, 4);
  });
  it("real estate preset includes other income and after-request capacity", () => {
    const r = assess(referencePresets.realEstate);
    expect(r.income).toBe(28500);
    expect(r.nonBank).toBe(500);
    expect(r.living).toBe(12450);
    expect(r.capacity).toBe(4475);
    expect(r.surplus).toBe(4850);
    expect(r.dbr).toBeCloseTo((11200 / 28500) * 100);
  });
  it("missing requested installment is unavailable, not zero", () => {
    const r = assess({ ...referencePresets.personal, requestedInstallment: undefined });
    expect(r.available).toBe(false);
    expect(r.monthly).toBeNull();
    expect(r.principal).toBeNull();
  });
  it("a missing income field is unavailable", () => {
    expect(assess({ ...referencePresets.personal, gross: NaN }).income).toBeNull();
  });
  it("GOSI is displayed but does not change income or eligibility", () => {
    expect(assess({ ...referencePresets.personal, net: 1 })).toEqual(
      assess(referencePresets.personal),
    );
  });
  it("zero-rate amortization uses the original principal helper branch", () => {
    expect(estimatePrincipalFromInstallment(494.5, 0, 60)).toBe(29670);
    expect(installment(29670, 60, 0)).toBe(494.5);
  });
  it.each(cases)("%s matches the original unrounded amortization helper", (_name, p) => {
    const source = html.match(/function estimatePrincipalFromInstallment\([^]*?\n {6}}/)?.[0];
    if (!source) throw new Error("Original principal helper missing");
    const originalPrincipal = new Function(
      `${source}; return estimatePrincipalFromInstallment;`,
    )() as (payment: number, rate: number, years: number) => number;
    const r = assess(p);
    if (r.capacity === null) throw new Error("Capacity unavailable");
    expect(r.principal).toBeCloseTo(originalPrincipal(r.capacity, p.rate, p.months / 12), 10);
  });
  it("salary sum action matches the original component sum", () => {
    const p = referencePresets.realEstate;
    expect(p.basic + p.housing + p.transport + p.allowances).toBe(26000);
    // The reference keeps the entered gross authoritative until the sum action.
    expect(assess({ ...p, gross: 27000 }).gross).toBe(27000);
  });
  it("missing expense cannot silently become zero", () => {
    const p = structuredClone(referencePresets.personal);
    delete p.expenses["food"];
    expect(assess(p).living).toBeNull();
  });
});
