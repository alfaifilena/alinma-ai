import { describe, expect, it } from "vitest";
import { assessProduct, compareProducts } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
import { referencePresets } from "@/lib/banking/reference-presets";
describe("supported reference calculations", () => {
  it.each(products.filter((p) => p.category === "auto" || p.deferral || p.transfer))(
    "does not invent pricing for $id",
    (product) => {
      const result = assessProduct(referencePresets.personal, product);
      expect(result.supported).toBe(false);
      expect(result.final).toBeNull();
      expect(result.total).toBeNull();
      expect(result.cost).toBeNull();
    },
  );
  it("keeps duration and shared assumptions identical in comparisons", () => {
    const selected = products.find((p) => p.id === "personal-1");
    if (!selected) throw new Error("missing product");
    const results = compareProducts({ ...referencePresets.personal, months: 48 }, selected);
    for (const result of results) {
      expect(result.months).toBe(48);
      expect(result.result.principal).toBeCloseTo(21685.280852, 4);
    }
  });
});
