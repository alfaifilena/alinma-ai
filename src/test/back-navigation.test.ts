import { describe, expect, it } from "vitest";
import { hasPreviousAppPage, parentPage } from "@/lib/banking/back-navigation";

describe("secondary page back navigation", () => {
  it("uses app history only when a previous app entry exists", () => {
    expect(hasPreviousAppPage(1)).toBe(true);
    expect(hasPreviousAppPage(3)).toBe(true);
    expect(hasPreviousAppPage(0)).toBe(false);
    expect(hasPreviousAppPage(undefined)).toBe(false);
  });
  it("falls back to the appropriate financing parent on direct entry", () => {
    expect(parentPage("/financing/results")).toEqual({ to: "/assessment" });
    expect(parentPage("/assessment")).toEqual({ to: "/financing" });
    expect(parentPage("/financing/product/estate-3")).toEqual({
      to: "/financing/category/$categoryId", params: { categoryId: "estate" },
    });
    expect(parentPage("/financing/category/auto")).toEqual({ to: "/financing" });
  });
  it.each(["/assistant", "/transfers", "/payments", "/cards", "/savings", "/upcoming", "/requests", "/employee", "/profile", "/notifications", "/financing"])(
    "returns direct entry %s to the home page", (path) => {
      expect(parentPage(path)).toEqual({ to: "/" });
    },
  );
});