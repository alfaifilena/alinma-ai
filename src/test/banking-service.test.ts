import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { initialState } from "@/lib/banking/state";
import { CONFIRMATION_TTL_MS, demoCookieOptions } from "@/lib/banking/confirmation";
import { referencePresets } from "@/lib/banking/reference-presets";
import { compareProducts, assessProduct } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
import { bankingErrors } from "@/lib/banking/errors";

const store = vi.hoisted(() => ({
  token: "private-test-session" as string | undefined,
  row: { id: "test-session", revision: 0, role: "customer", state: {} as unknown },
  cookie: vi.fn(),
  beforeWrite: undefined as (() => void) | undefined,
  failWrites: false,
  missingRow: false,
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
        maybeSingle: async () => ({
          data: store.missingRow ? null : structuredClone(store.row),
          error: null,
        }),
        update: (value: typeof store.row) => {
          update = value;
          return query;
        },
        then: (resolve: (result: unknown) => unknown) => {
          const beforeWrite = store.beforeWrite;
          store.beforeWrite = undefined;
          beforeWrite?.();
          if (store.failWrites)
            return Promise.resolve(
              resolve({ data: null, error: { message: "private database diagnostic" } }),
            );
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
import "@/integrations/supabase/client.server";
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
  store.beforeWrite = undefined;
  store.failWrites = false;
  store.missingRow = false;
});
describe("realistic server-side banking safeguards", () => {
  const ledger = () => store.row.state as typeof initialState;
  it("uses the recorded safety buffer for payment recommendations", async () => {
    ledger().balance = 1000;
    ledger().buffer = 800;
    ledger().bills = [
      { id: "test-bill", name: "test", amount: 500, paid: false, due: "2026-12-01" },
    ];
    expect(await toolRead("detectPaymentShortfall", {}, ledger())).toEqual([
      expect.objectContaining({ shortfall: 300 }),
    ]);
  });
  it("rejects unsupported source-account selections without altering the ledger", async () => {
    const before = structuredClone(store.row);
    await expect(
      perform({
        kind: "prepare",
        operation: "transfer",
        source: "savings",
        destination: "demo-B",
        amount: 500,
      }),
    ).rejects.toThrow(bankingErrors.invalidAccount);
    expect(store.row).toEqual(before);
  });
  it.each(["app", "chat"] as const)(
    "rejects a 1500 transfer from 1000 via %s without changing any record",
    async (origin) => {
      ledger().balance = 1000;
      const before = structuredClone(store.row);
      await expect(
        perform({
          kind: "prepare",
          operation: "transfer",
          amount: 1500,
          destination: "demo-B",
          initiated_from: origin,
        }),
      ).rejects.toThrow(bankingErrors.insufficientBalance);
      expect(store.row).toEqual(before);
    },
  );
  it.each([500, 1000])(
    "confirms %s from 1000 and credits the recipient atomically with no configured fees",
    async (amount) => {
      ledger().balance = 1000;
      const intent = await perform({
        kind: "prepare",
        operation: "transfer",
        amount,
        destination: "demo-B",
      });
      expect(ledger().balance).toBe(1000);
      const result = await perform({ kind: "confirm", id: intent.pending?.id });
      expect(result.balance).toBe(1000 - amount);
      expect(result.accounts["B"]?.balance).toBe(18400 + amount);
      expect(result.transactions[0]?.amount).toBe(-amount);
      expect(ledger()).toMatchObject({
        balance: 1000 - amount,
        accounts: { B: { balance: 18400 + amount } },
      });
    },
  );
  it("rejects a transfer from a zero-balance account", async () => {
    ledger().balance = 0;
    const before = structuredClone(store.row);
    await expect(
      perform({ kind: "prepare", operation: "transfer", amount: 1, destination: "demo-B" }),
    ).rejects.toThrow(bankingErrors.insufficientBalance);
    expect(store.row).toEqual(before);
  });
  it.each([0, -500, 0.001, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid amount %s without a pending or successful record",
    async (amount) => {
      const before = structuredClone(store.row);
      await expect(
        perform({ kind: "prepare", operation: "transfer", amount, destination: "demo-B" }),
      ).rejects.toThrow(bankingErrors.invalidAmount);
      expect(store.row).toEqual(before);
    },
  );
  it("rechecks the latest stored balance after preparation", async () => {
    ledger().balance = 1000;
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 800,
      destination: "demo-B",
    });
    ledger().balance = 500;
    store.row.revision += 1;
    const before = structuredClone(store.row);
    await expect(perform({ kind: "confirm", id: intent.pending?.id })).rejects.toThrow(
      bankingErrors.insufficientBalance,
    );
    expect(store.row).toEqual(before);
  });
  it("handles a concurrent spend between validation and commit without overwriting it", async () => {
    ledger().balance = 1000;
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 800,
      destination: "demo-B",
    });
    store.beforeWrite = () => {
      ledger().balance = 300;
      store.row.revision += 1;
    };
    await expect(perform({ kind: "confirm", id: intent.pending?.id })).rejects.toThrow(
      bankingErrors.insufficientBalance,
    );
    expect(ledger().balance).toBe(300);
    expect(ledger().accounts).toEqual({});
    expect(ledger().transactions).toEqual(initialState.transactions);
    expect(ledger().executed).toEqual([]);
  });
  it("simultaneous confirmations of one transfer debit and credit exactly once", async () => {
    ledger().balance = 1000;
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 600,
      destination: "demo-B",
    });
    const results = await Promise.allSettled([
      perform({ kind: "confirm", id: intent.pending?.id }),
      perform({ kind: "confirm", id: intent.pending?.id }),
    ]);
    expect(
      results
        .filter((result) => result.status === "rejected")
        .map((result) => (result.reason instanceof Error ? result.reason.stack : result.reason)),
    ).toEqual([]);
    expect(ledger().balance).toBe(400);
    expect(ledger().accounts["B"]?.balance).toBe(19000);
    expect(ledger().transactions.filter((t) => t.id === intent.pending?.id)).toHaveLength(1);
    expect(ledger().executed).toEqual([intent.pending?.id]);
  });
  it("two simultaneous 600 transfers cannot spend more than a combined balance of 1000", async () => {
    ledger().balance = 1000;
    const intents = await Promise.allSettled([
      perform({ kind: "prepare", operation: "transfer", amount: 600, destination: "demo-B" }),
      perform({ kind: "prepare", operation: "transfer", amount: 600, destination: "demo-C" }),
    ]);
    const prepared = intents.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    expect(prepared.length).toBeGreaterThan(0);
    const confirmed = await Promise.allSettled(
      prepared.map((intent) => perform({ kind: "confirm", id: intent.pending?.id })),
    );
    expect(confirmed.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const before = structuredClone(store.row);
    await expect(
      perform({ kind: "prepare", operation: "transfer", amount: 600, destination: "demo-C" }),
    ).rejects.toThrow(bankingErrors.insufficientBalance);
    expect(store.row).toEqual(before);
    expect(ledger().balance).toBe(400);
    expect(ledger().transactions).toHaveLength(initialState.transactions.length + 1);
    expect(
      Object.values(ledger().accounts).reduce(
        (sum, account) =>
          sum +
          account.transactions
            .filter((t) => t.id === ledger().executed[0])
            .reduce((n, t) => n + t.amount, 0),
        0,
      ),
    ).toBe(600);
  });
  it("failed persistence produces no result, debit or beneficiary credit", async () => {
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "demo-B",
    });
    const before = structuredClone(store.row);
    store.failWrites = true;
    await expect(perform({ kind: "confirm", id: intent.pending?.id })).rejects.toThrow(
      bankingErrors.unavailable,
    );
    expect(store.row).toEqual(before);
  });
  it.each(["bill", "save", "protect", "internal", "card"] as const)(
    "failed %s persistence leaves all balances, status and records unchanged",
    async (operation) => {
      const intent = await perform(
        operation === "card"
          ? { kind: "card" }
          : {
              kind: "prepare",
              operation,
              amount: 500,
              destination: operation === "bill" ? "electric" : "savings",
              ...(operation === "internal" ? { source: "current" as const } : {}),
            },
      );
      const before = structuredClone(store.row);
      store.failWrites = true;
      await expect(perform({ kind: "confirm", id: intent.pending?.id })).rejects.toThrow(
        bankingErrors.unavailable,
      );
      expect(store.row).toEqual(before);
    },
  );
  it("missing financing expense inputs cannot produce a submitted application", async () => {
    ledger().profile = structuredClone(referencePresets.personal);
    delete ledger().profile.expenses["food"];
    const before = structuredClone(store.row);
    await expect(
      perform({ kind: "submit", id: "FIN-MISSING", destination: "personal-1" }),
    ).rejects.toThrow("يرجى استكمال");
    expect(store.row).toEqual(before);
  });
  it("a missing stored session cannot create a new account during mutation", async () => {
    store.missingRow = true;
    await expect(
      perform({ kind: "prepare", operation: "transfer", amount: 500, destination: "b1" }),
    ).rejects.toThrow("تعذر الوصول إلى جلسة الحساب");
    expect(store.row.revision).toBe(0);
  });
  it("insufficient bill payment preserves bill status and history", async () => {
    ledger().balance = 100;
    const before = structuredClone(store.row);
    await expect(
      perform({ kind: "prepare", operation: "bill", destination: "electric" }),
    ).rejects.toThrow(bankingErrors.insufficientBalance);
    expect(store.row).toEqual(before);
  });
  it("settled bills cannot be paid again", async () => {
    const intent = await perform({ kind: "prepare", operation: "bill", destination: "electric" });
    await perform({ kind: "confirm", id: intent.pending?.id });
    const before = structuredClone(store.row);
    await expect(
      perform({ kind: "prepare", operation: "bill", destination: "electric" }),
    ).rejects.toThrow(bankingErrors.paidBill);
    expect(store.row).toEqual(before);
  });
  it("bill amount changes after confirmation require a new review", async () => {
    const intent = await perform({ kind: "prepare", operation: "bill", destination: "electric" });
    const bill = ledger().bills[0];
    if (!bill) throw new Error("missing bill");
    bill.amount = 400;
    const before = structuredClone(store.row);
    await expect(perform({ kind: "confirm", id: intent.pending?.id })).rejects.toThrow(
      bankingErrors.bill,
    );
    expect(store.row).toEqual(before);
  });
  it.each(["current", "savings"] as const)(
    "internal %s insufficient funds preserves both balances",
    async (source) => {
      ledger().balance = 1000;
      ledger().savings = 1000;
      const before = structuredClone(store.row);
      await expect(
        perform({
          kind: "prepare",
          operation: "internal",
          source,
          destination: source === "current" ? "savings" : "current",
          amount: 1500,
        }),
      ).rejects.toThrow(bankingErrors.insufficientBalance);
      expect(store.row).toEqual(before);
    },
  );
  it("invalid beneficiaries are rejected centrally", async () => {
    const before = structuredClone(store.row);
    await expect(
      perform({ kind: "prepare", operation: "transfer", amount: 100, destination: "unknown" }),
    ).rejects.toThrow(bankingErrors.beneficiary);
    expect(store.row).toEqual(before);
  });
  it("card freeze and unfreeze persist only after explicit confirmation", async () => {
    const freeze = await perform({ kind: "card" });
    expect(ledger().cardFrozen).toBe(false);
    await perform({ kind: "confirm", id: freeze.pending?.id });
    expect(ledger().cardFrozen).toBe(true);
    const unfreeze = await perform({ kind: "card" });
    expect(ledger().cardFrozen).toBe(true);
    await perform({ kind: "confirm", id: unfreeze.pending?.id });
    expect(ledger().cardFrozen).toBe(false);
    expect(ledger().balance).toBe(initialState.balance);
    expect(ledger().transactions).toEqual(initialState.transactions);
  });
  it("financing submission remains pending until an employee decision and is idempotent", async () => {
    await perform({
      kind: "selection",
      destination: "personal-1",
      profile: referencePresets.personal,
    });
    await perform({ kind: "submit", destination: "personal-1", id: "FIN-REVIEW" });
    await perform({ kind: "submit", destination: "personal-1", id: "FIN-REVIEW" });
    expect(ledger().applications).toHaveLength(1);
    expect(ledger().applications[0]?.status).toBe("بانتظار مراجعة الموظف");
    await expect(
      perform({ kind: "decision", id: "FIN-REVIEW", destination: "اعتماد تجريبي" }),
    ).rejects.toThrow("حساب الموظف");
    await perform({ kind: "role", role: "employee" });
    await perform({
      kind: "decision",
      id: "FIN-REVIEW",
      destination: "طلب معلومات إضافية",
      text: "يُرجى إرفاق إثبات الدخل",
    });
    expect(ledger().applications[0]?.status).toBe("طلب معلومات إضافية");
    expect(ledger().applications[0]?.audit).toHaveLength(2);
    expect(ledger().balance).toBe(initialState.balance);
  });
});
describe("persisted confirmation lifecycle", () => {
  it("removes legacy permanently stored conversation on read without changing account records", async () => {
    const state = store.row.state as typeof initialState;
    state.messages = [
      {
        id: "legacy",
        role: "assistant",
        parts: [{ type: "text", text: "Old login conversation" }],
      },
    ];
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
      const existing = [
        {
          id: "existing",
          role: "user" as const,
          parts: [{ type: "text" as const, text: "سؤالي السابق" }],
        },
      ];
      (store.row.state as typeof initialState).messages = structuredClone(existing);
      const intent = await perform(
        operation === "card"
          ? { kind: "card" }
          : {
              kind: "prepare",
              operation,
              amount: 500,
              destination:
                operation === "bill" ? "electric" : operation === "internal" ? "savings" : "b1",
              ...(operation === "internal" ? { source: "current" as const } : {}),
            },
      );
      expect(intent.pending?.initiated_from).toBe("app");
      expect(intent.messages).toEqual([]);
      const result = await perform({
        kind: "confirm",
        id: intent.pending?.id,
        initiated_from: "chat",
      });
      expect(result.messages).toEqual([]);
      expect((store.row.state as typeof initialState).messages).toEqual([]);
      expect(result.executed).toContain(intent.pending?.id);
      if (operation === "card") expect(result.cardFrozen).toBe(true);
      else
        expect(result.transactions[0]).toMatchObject({
          id: intent.pending?.id,
          initiated_from: "app",
          type: operation,
        });
    },
  );
  it("direct 500 SAR transfer updates live read tools without adding chat messages", async () => {
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "b1",
    });
    const result = await perform({ kind: "confirm", id: intent.pending?.id });
    expect(result.balance).toBe(24080.75);
    expect(result.messages).toHaveLength(0);
    expect(await toolRead("getAccounts", {}, result)).toMatchObject({ balance: 24080.75 });
    expect(await toolRead("getTransactions", {}, result)).toContainEqual(
      expect.objectContaining({ amount: -500 }),
    );
  });
  it("chat 500 SAR transfer retains origin through renewal and emits one result after confirmation", async () => {
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "b1",
      initiated_from: "chat",
    });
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
    state.messages = [
      { id: "old", role: "user", parts: [{ type: "text", text: "previous login" }] },
    ];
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
    await expect(
      perform({ kind: "selection", destination: "personal-1", profile: referencePresets.personal }),
    ).rejects.toThrow("حساب العميلة");
    await expect(perform({ kind: "submit", destination: "personal-1" })).rejects.toThrow(
      "حساب العميلة",
    );
    expect(store.row.revision).toBe(0);
  });
  it("confirming a previous session's pending chat action cannot restore its chat in a new session", async () => {
    const intent = await perform({
      kind: "prepare",
      operation: "transfer",
      amount: 500,
      destination: "b1",
      initiated_from: "chat",
    });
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
    ).rejects.toThrow(bankingErrors.insufficientBalance);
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
    ).rejects.toThrow(bankingErrors.invalidAccount);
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
