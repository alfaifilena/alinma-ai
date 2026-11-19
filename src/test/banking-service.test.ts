import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { initialState } from "@/lib/banking/state";
import { CONFIRMATION_TTL_MS, demoCookieOptions } from "@/lib/banking/confirmation";

const store = vi.hoisted(() => ({
  token: "private-test-session" as string | undefined,
  row: { id: "test-session", revision: 0, role: "customer", state: {} as unknown },
  cookie: vi.fn(),
}));
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: () => store.token,
  setCookie: store.cookie,
  setResponseHeader: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => {
      let revision: number | undefined;
      let update: typeof store.row | undefined;
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => {
          if (key === "revision") revision = Number(value);
          return query;
        },
        maybeSingle: async () => ({ data: structuredClone(store.row), error: null }),
        update: (value: typeof store.row) => {
          update = value;
          return query;
        },
        then: (resolve: (result: unknown) => unknown) => {
          const matches = revision === store.row.revision;
          if (matches && update) Object.assign(store.row, structuredClone(update));
          return Promise.resolve(
            resolve({ data: matches ? [{ id: store.row.id }] : [], error: null }),
          );
        },
      };
      return query;
    },
  },
}));
import { perform } from "@/lib/banking/service.server";
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  store.token = "private-test-session";
  store.row = {
    id: "test-session",
    revision: 0,
    role: "customer",
    state: structuredClone(initialState),
  };
  store.cookie.mockClear();
});
describe("persisted confirmation lifecycle", () => {
  it("creates a server deadline and uses an embedded-safe private cookie", async () => {
    const state = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "b2",
    });
    expect(
      Date.parse(state.pending?.expiresAt ?? "") - Date.parse(state.pending?.createdAt ?? ""),
    ).toBe(CONFIRMATION_TTL_MS);
    expect(store.cookie).toHaveBeenCalledWith(
      "alinma_demo",
      "private-test-session",
      demoCookieOptions,
    );
    expect(demoCookieOptions).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "none",
      partitioned: true,
    });
  });
  it("a stale cancel cannot delete a newer confirmation", async () => {
    const first = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "b2",
    });
    const next = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 100,
      destination: "b1",
    });
    const result = await perform({ kind: "cancel", id: first.pending?.id });
    expect(result.pending?.id).toBe(next.pending?.id);
    expect(result.pending?.destination).toBe("b1");
  });
  it("renews expired intent with a new id and executes it only once", async () => {
    const first = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "b2",
    });
    const state = store.row.state as typeof initialState;
    if (!state.pending) throw new Error("pending missing");
    state.pending.expiresAt = "2026-01-01T00:00:00.000Z";
    await expect(perform({ kind: "confirm", id: first.pending?.id })).rejects.toThrow(
      "انتهت صلاحية التأكيد",
    );
    const renewed = await perform({ kind: "renew", id: first.pending?.id });
    expect(renewed.pending?.id).not.toBe(first.pending?.id);
    expect(renewed.pending?.destination).toBe("b2");
    const confirmed = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(confirmed.balance).toBe(24080.75);
    const duplicate = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(duplicate.balance).toBe(24080.75);
    expect(duplicate.transactions).toHaveLength(5);
  });
  it("missing session cannot silently replace the confirmation account", async () => {
    store.token = undefined;
    await expect(perform({ kind: "confirm", id: "pending" })).rejects.toThrow(
      "تعذر الوصول إلى جلسة الحساب",
    );
    expect(store.row.revision).toBe(0);
  });
});
