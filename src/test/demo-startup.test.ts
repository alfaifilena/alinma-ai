import { describe, expect, it, vi } from "vitest";

// The demo's HTTP-only cookie is its session. Startup must not initialize
// browser account auth, even when the browser auth configuration is absent.
vi.mock("@/integrations/supabase/client", () => {
  throw new Error(
    "Missing Supabase environment variable(s): SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY.",
  );
});

describe("demo startup", () => {
  it("loads without browser auth configuration", async () => {
    const { startInstance } = await import("@/start");
    expect(startInstance).toBeDefined();
  });
});
