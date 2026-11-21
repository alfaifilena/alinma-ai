import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { initialState } from "@/lib/banking/state";
import { CONFIRMATION_TTL_MS, demoCookieOptions } from "@/lib/banking/confirmation";
import { referencePresets } from "@/lib/banking/reference-presets";
import { compareProducts, assessProduct } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";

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
import { getDemoSession, perform, toolRead } from "@/lib/banking/service.server";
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
  it("removes legacy permanently stored conversation on read without changing account records", async () => {
    const state = store.row.state as typeof initialState;
    state.messages = [{ id: "legacy", role: "assistant", parts: [{ type: "text", text: "Old login conversation" }] }];
    const before = structuredClone(state);
    const session = await getDemoSession();
    expect(session.state.messages).toEqual([]);
    expect((store.row.state as typeof initialState).messages).toEqual([]);
    expect(session.revision).toBe(1);
    expect(session.state.balance).toBe(before.balance);
    expect(session.state.transactions).toEqual(before.transactions);
    expect(session.state.applications).toEqual(before.applications);
  });
  it.each(["transfer", "bill", "save", "protect", "internal", "card"] as const)(
    "direct %s preserves the conversation while persisting the banking action",
    async (operation) => {
      const existing = [{ id: "existing", role: "user" as const, parts: [{ type: "text" as const, text: "سؤالي السابق" }] }];
      (store.row.state as typeof initialState).messages = structuredClone(existing);
      const intent = await perform(operation === "card" ? { kind: "card" } : {
        kind: "prepare", operation, amount: 500,
        destination: operation === "bill" ? "electric" : operation === "internal" ? "savings" : "b1",
        ...(operation === "internal" ? { source: "current" as const } : {}),
      });
      expect(intent.pending?.initiated_from).toBe("app");
      expect(intent.messages).toEqual([]);
      const result = await perform({ kind: "confirm", id: intent.pending?.id, initiated_from: "chat" });
      expect(result.messages).toEqual([]);
      expect((store.row.state as typeof initialState).messages).toEqual([]);
      expect(result.executed).toContain(intent.pending?.id);
      if (operation === "card") expect(result.cardFrozen).toBe(true);
      else expect(result.transactions[0]).toMatchObject({ id: intent.pending?.id, initiated_from: "app", type: operation });
    },
  );
  it("direct 500 SAR transfer updates live read tools without adding chat messages", async () => {
    const intent = await perform({ kind: "prepare", operation: "transfer", amount: 500, destination: "b1" });
    const result = await perform({ kind: "confirm", id: intent.pending?.id });
    expect(result.balance).toBe(24080.75);
    expect(result.messages).toHaveLength(0);
    expect(await toolRead("getAccounts", {}, result)).toMatchObject({ balance: 24080.75 });
    expect(await toolRead("getTransactions", {}, result)).toContainEqual(expect.objectContaining({ amount: -500 }));
  });
  it("chat 500 SAR transfer retains origin through renewal and emits one result after confirmation", async () => {
    const intent = await perform({ kind: "prepare", operation: "transfer", amount: 500, destination: "b1", initiated_from: "chat" });
    expect(intent.messages).toHaveLength(1);
    expect(intent.balance).toBe(24580.75);
    const renewed = await perform({ kind: "renew", id: intent.pending?.id, initiated_from: "app" });
    expect(renewed.pending?.initiated_from).toBe("chat");
    const result = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(result.balance).toBe(24080.75);
    expect(result.transactions[0]?.initiated_from).toBe("chat");
    expect(result.messages.filter((m) => m.id === renewed.pending?.id)).toHaveLength(1);
    expect(result.messages).toHaveLength(1);
    const duplicate = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(duplicate.messages).toEqual([]);
    expect((store.row.state as typeof initialState).messages).toEqual([]);
  });
  it("ending the chat session rotates only its cookie and preserves balances, applications and audit", async () => {
    const state = store.row.state as typeof initialState;
    state.messages = [{ id: "old", role: "user", parts: [{ type: "text", text: "previous login" }] }];
    const before = structuredClone(state);
    const result = await perform({ kind: "endChatSession" });
    expect(result.messages).toEqual([]);
    expect(result.chatSessionId).not.toBe("private-test-session");
    expect(result.balance).toBe(before.balance);
    expect(result.savings).toBe(before.savings);
    expect(result.transactions).toEqual(before.transactions);
    expect(result.applications).toEqual(before.applications);
    const chatCall = store.cookie.mock.calls.find((args) => args[0] === "alinma_chat");
    expect(chatCall?.[2]).not.toHaveProperty("maxAge");
    expect((store.row.state as typeof initialState).messages).toEqual([]);
  });
  it("employee mode still cannot persist customer scenarios or submit applications", async () => {
    store.row.role = "employee";
    await expect(perform({ kind: "selection", destination: "personal-1", profile: referencePresets.personal })).rejects.toThrow("حساب العميلة");
    await expect(perform({ kind: "submit", destination: "personal-1" })).rejects.toThrow("حساب العميلة");
    expect(store.row.revision).toBe(0);
  });
  it("confirming a previous session's pending chat action cannot restore its chat in a new session", async () => {
    const intent = await perform({ kind: "prepare", operation: "transfer", amount: 500, destination: "b1", initiated_from: "chat" });
    const state = store.row.state as typeof initialState;
    if (!state.pending) throw new Error("Missing pending operation");
    state.pending.chatSessionId = "ended-session";
    const renewed = await perform({ kind: "renew", id: intent.pending?.id });
    expect(renewed.messages).toEqual([]);
    const confirmed = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(confirmed.messages).toEqual([]);
    expect(confirmed.balance).toBe(24080.75);
    expect(confirmed.transactions[0]?.initiated_from).toBe("chat");
  });
  it("direct financing submission preserves chat and stores application origin", async () => {
    (store.row.state as typeof initialState).profile = structuredClone(referencePresets.personal);
    const result = await perform({ kind: "submit", destination: "personal-1", id: "FIN-APP-ONLY" });
    expect(result.applications[0]).toMatchObject({ id: "FIN-APP-ONLY", initiated_from: "app" });
    expect(result.messages).toHaveLength(0);
  });
  it("persists the selected same-product duration and reproduces its employee calculations", async () => {
    const product = products.find((p) => p.id === "personal-1");
    if (!product) throw new Error("missing product");
    const scenario = compareProducts({ ...referencePresets.personal, months: 48 }, product)[0];
    if (!scenario) throw new Error("missing scenario");
    await perform({ kind: "selection", destination: product.id, profile: scenario.profile });
    const submitted = await perform({
      kind: "submit",
      destination: product.id,
      id: "FIN-DURATION-36",
    });
    const app = submitted.applications[0];
    if (!app) throw new Error("missing application");
    expect(app.product).toBe("personal-1");
    expect(app.months).toBe(36);
    expect(app.amount).toBe(100000);
    expect(app.profile.requestedInstallment).toBe(scenario.result.monthly);
    const persisted = store.row.state as typeof initialState;
    expect(persisted.applications[0]?.months).toBe(36);
    const report = assessProduct(app.profile, product);
    expect(report.dbr).toBe(scenario.result.dbr);
    expect(report.surplus).toBe(scenario.result.surplus);
    expect(report.principal).toBe(scenario.result.principal);
  });
  it("confirms all 21,100 savings into current and persists both balances and history", async () => {
    const s = store.row.state as typeof initialState;
    s.savings = 21100;
    const intent = await perform({
      kind: "prepare",
      operation: "internal",
      source: "savings",
      destination: "current",
      amount: 21100,
    });
    expect(intent.savings).toBe(21100);
    const renewed = await perform({ kind: "renew", id: intent.pending?.id });
    expect(renewed.pending?.source).toBe("savings");
    const result = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(result.savings).toBe(0);
    expect(result.balance).toBe(45680.75);
    expect(store.row.state).toMatchObject({ savings: 0, balance: 45680.75 });
    expect(result.transactions[0]).toMatchObject({
      type: "internal",
      amount: 21100,
      source: "savings",
      destination: "current",
    });
    const duplicate = await perform({ kind: "confirm", id: renewed.pending?.id });
    expect(duplicate.balance).toBe(45680.75);
  });
  it("allows an explicit current-to-savings transfer beyond the safe recommendation", async () => {
    const intent = await perform({
      kind: "prepare",
      operation: "internal",
      source: "current",
      destination: "savings",
      amount: 21100,
    });
    const result = await perform({ kind: "confirm", id: intent.pending?.id });
    expect(result.balance).toBe(3480.75);
    expect(result.savings).toBe(28600);
    expect(store.row.state).toMatchObject({ balance: 3480.75, savings: 28600 });
    expect(result.transactions[0]).toMatchObject({
      type: "internal",
      amount: -21100,
      source: "current",
      destination: "savings",
    });
  });
  it("rejects insufficient savings without moving money", async () => {
    await expect(
      perform({
        kind: "prepare",
        operation: "internal",
        source: "savings",
        destination: "current",
        amount: 21100,
      }),
    ).rejects.toThrow("الرصيد المتاح");
    expect(store.row.revision).toBe(0);
  });
  it("rejects an internal transfer to the same account", async () => {
    await expect(
      perform({
        kind: "prepare",
        operation: "internal",
        source: "savings",
        destination: "savings",
        amount: 500,
      }),
    ).rejects.toThrow("حسابين مختلفين");
    expect(store.row.revision).toBe(0);
  });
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
