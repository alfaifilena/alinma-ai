import { getCookie, setCookie, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { initialState, stateSchema, type BankState } from "./state";
import { profileSchema, savingsOpportunity, shortfalls, validateDebit } from "./engine";
import { bankingErrors } from "./errors";
import { accountBeneficiaries } from "./state";
import { products } from "./catalog";
import { executeVirtual, switchAccount, appendOperationChat } from "./virtual";
import { CONFIRMATION_TTL_MS, demoCookieOptions, confirmationExpired } from "./confirmation";
import { assessProduct } from "./scenarios";
import { withoutConversation } from "./chat-session";
import { checkTransferOtp, requiresTransferOtp, OTP_TTL_MS, OTP_MAX_ATTEMPTS } from "./transfer-otp";
class BankingConflictError extends Error {}
// Cache only the module import, never customer state or authorization decisions.
// All concurrent requests use the same service-client module initialization.
let adminModule: Promise<typeof import("@/integrations/supabase/client.server")> | undefined;
function getDemoAdmin() {
  adminModule ??= import("@/integrations/supabase/client.server");
  return adminModule;
}

export function getChatSessionId(renew = false) {
  const existing = getCookie("alinma_chat");
  if (existing && !renew) return existing;
  const id = crypto.randomUUID();
  const { maxAge: _maxAge, ...options } = demoCookieOptions;
  setCookie("alinma_chat", id, options);
  return id;
}
async function hash(value: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
  )
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export async function getDemoSession(requireExisting = false) {
  setResponseHeader("Cache-Control", "private, no-store");
  const chatSessionId = getChatSessionId();
  const { supabaseAdmin } = await getDemoAdmin();
  let token = getCookie("alinma_demo");
  if (!token && requireExisting)
    throw new Error("تعذر الوصول إلى جلسة الحساب. حدّثي الصفحة ثم أعيدي مراجعة العملية.");
  if (!token) {
    token = crypto.randomUUID() + crypto.randomUUID();
  }
  // Reissue existing tokens too, upgrading earlier Strict cookies without
  // changing the account identity or deleting any persisted data.
  setCookie("alinma_demo", token, demoCookieOptions);
  const tokenHash = await hash(token);
  const { data, error } = await supabaseAdmin
    .from("banking_demo_sessions")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw new Error("تعذر تحميل الحساب. يرجى المحاولة مجددًا.");
  if (data) {
    const parsed = stateSchema.parse(data.state);
    const session = {
      id: data.id,
      revision: data.revision,
      role: data.role,
      chatSessionId,
      state: withoutConversation(parsed),
    };
    if (
      parsed.messages.length ||
      Object.values(parsed.accounts).some((account) => account.messages.length)
    ) {
      await saveDemo(session, session.state);
      session.revision += 1;
    }
    return session;
  }
  if (requireExisting)
    throw new Error("تعذر الوصول إلى جلسة الحساب. يُرجى تحديث الصفحة وإعادة مراجعة العملية.");
  const { data: created, error: insertError } = await supabaseAdmin
    .from("banking_demo_sessions")
    .insert({ token_hash: tokenHash, state: JSON.parse(JSON.stringify(initialState)) })
    .select()
    .single();
  if (insertError || !created) throw new Error("تعذر فتح جلسة الحساب. يرجى المحاولة مجددًا.");
  return {
    id: created.id,
    revision: created.revision,
    role: created.role,
    chatSessionId,
    state: stateSchema.parse(created.state),
  };
}
export async function saveDemo(
  session: Awaited<ReturnType<typeof getDemoSession>>,
  state: BankState,
  role = session.role,
) {
  const { supabaseAdmin } = await getDemoAdmin();
  const { data, error } = await supabaseAdmin
    .from("banking_demo_sessions")
    .update({
      state: JSON.parse(JSON.stringify(withoutConversation(state))),
      role,
      revision: session.revision + 1,
    })
    .eq("id", session.id)
    .eq("revision", session.revision)
    .select("id");
  if (error) throw new Error(bankingErrors.unavailable);
  if (!data?.length) throw new BankingConflictError(bankingErrors.conflict);
}
export const actionSchema = z.object({
  kind: z.enum([
    "prepare",
    "confirm",
    "cancel",
    "card",
    "profile",
    "submit",
    "decision",
    "role",
    "customer",
    "buffer",
    "selection",
    "renew",
    "endChatSession",
    "requestOtp",
    "addBeneficiary",
  ]),
  id: z.string().max(100).optional(),
  otp: z.string().regex(/^\d{6}$/, "يرجى إدخال رمز التحقق المكوّن من ستة أرقام.").optional(),
  beneficiary: z.object({
    name: z.string().trim().min(2).max(100),
    bank: z.string().trim().min(2).max(80),
    last: z.string().regex(/^\d{4}$/),
  }).strict().optional(),
  destination: z.string().max(100).optional(),
  amount: z
    .number()
    .finite(bankingErrors.invalidAmount)
    .min(0, bankingErrors.invalidAmount)
    .max(10000000, bankingErrors.invalidAmount)
    .optional(),
  operation: z.enum(["transfer", "bill", "save", "protect", "internal"]).optional(),
  source: z.enum(["current", "savings"]).optional(),
  initiated_from: z.enum(["chat", "app"]).optional(),
  profile: profileSchema.optional(),
  text: z.string().max(1000).optional(),
  role: z.enum(["customer", "employee"]).optional(),
});
export async function perform(input: z.infer<typeof actionSchema>) {
  const session = await getDemoSession(true);
  const s = session.state;
  const date = new Date().toISOString();
  const notify = (text: string) => s.notifications.unshift({ id: crypto.randomUUID(), text, date });
  if (input.kind === "endChatSession") {
    const chatSessionId = getChatSessionId(true);
    await saveDemo(session, s);
    return { ...s, demoRole: session.role, chatSessionId };
  }
  if (input.kind === "role") {
    const role = input.role ?? "customer";
    await saveDemo(session, s, role);
    return { ...s, demoRole: role, chatSessionId: session.chatSessionId };
  }
  if (input.kind === "decision") {
    if (session.role !== "employee") throw new Error("هذا الإجراء متاح من حساب الموظف فقط");
    const app = s.applications.find((a) => a.id === input.id);
    if (!app) throw new Error("الطلب غير موجود");
    const status = z
      .enum(["اعتماد تجريبي", "رفض تجريبي", "طلب معلومات إضافية", "إعادة للتعديل"])
      .parse(input.destination);
    if (status !== "اعتماد تجريبي" && !input.text?.trim()) throw new Error("يرجى كتابة سبب القرار");
    if (
      app.status !== "بانتظار مراجعة الموظف" &&
      app.status !== "طلب معلومات إضافية" &&
      app.status !== "إعادة للتعديل"
    )
      throw new Error("تم اتخاذ القرار بالفعل");
    app.status = status;
    app.reason = input.text ?? "";
    app.audit.push(`${date} — ${status}: ${app.reason}`);
    notify(`طلبك ${app.id}: ${status}`);
  } else {
    if (session.role !== "customer") throw new Error("انتقلي إلى حساب العميلة لإجراء العمليات");
    let operationChatSessionId = session.chatSessionId;
    if (input.kind === "addBeneficiary") {
      const b = actionSchema.shape.beneficiary.parse(input.beneficiary);
      if (!b) throw new Error("يرجى استكمال اسم المستفيد والمصرف وآخر أربعة أرقام من الحساب التجريبي.");
      if (accountBeneficiaries(s).some((existing) => existing.name === b.name && existing.bank === b.bank && existing.last === b.last))
        throw new Error("المستفيد محفوظ بالفعل. يرجى اختياره من القائمة.");
      s.savedBeneficiaries.push({ ...b, id: `saved-${crypto.randomUUID()}`, nickname: "" });
    }
    if (input.kind === "renew") {
      const pending = s.pending;
      if (!pending || pending.id !== input.id)
        throw new Error("راجعي العملية من جديد لإنشاء تأكيد صالح");
      operationChatSessionId = pending.chatSessionId ?? "previous-session";
      input = {
        kind: pending.kind === "card" ? "card" : "prepare",
        operation: pending.kind === "card" ? undefined : pending.kind,
        amount: pending.amount,
        destination: pending.destination,
        source: pending.source,
        initiated_from: pending.initiated_from ?? "app",
      };
    }
    if (input.kind === "prepare") {
      const kind = input.operation;
      if (!kind) throw new Error("حددي نوع العملية");
      if (
        input.source &&
        kind !== "internal" &&
        input.source !== (kind === "protect" ? "savings" : "current")
      )
        throw new Error(bankingErrors.invalidAccount);
      let amount = input.amount ?? 0;
      let label = "";
      let destination = input.destination ?? "";
      if (kind === "transfer") {
        const b = accountBeneficiaries(s).find((b) => b.id === destination);
        if (!b) throw new Error(bankingErrors.beneficiary);
        if (destination === `demo-${s.customer}`) throw new Error("اختاري حسابًا آخر للتحويل");
        label = `${b.name} — ${b.bank} — ****${b.last}`;
      }
      if (kind === "bill") {
        const bill = s.bills.find((b) => b.id === destination);
        if (bill?.paid) throw new Error(bankingErrors.paidBill);
        if (!bill) throw new Error(bankingErrors.bill);
        amount = bill.amount;
        label = bill.name;
      }
      if (kind === "save") {
        validateDebit(s.balance, amount);
        const max = savingsOpportunity(s).suggested;
        if (max === null) throw new Error(bankingErrors.savingsMissing);
        if (amount > max) throw new Error(bankingErrors.savingsLimit);
        label = "حساب الادخار";
        destination = "savings";
      }
      if (kind === "internal") {
        if (
          !input.source ||
          !["current", "savings"].includes(destination) ||
          input.source === destination
        )
          throw new Error(bankingErrors.invalidAccount);
        label =
          input.source === "savings"
            ? "تحويل داخلي من حساب الادخار إلى الحساب الجاري"
            : "تحويل داخلي من الحساب الجاري إلى حساب الادخار";
      }
      if (kind === "protect") {
        label = "الحساب الجاري";
        destination = "current";
      }
      validateDebit(
        kind === "protect" || (kind === "internal" && input.source === "savings")
          ? s.savings
          : s.balance,
        amount,
      );
      s.pending = {
        id: crypto.randomUUID(),
        kind,
        initiated_from: input.initiated_from ?? "app",
        chatSessionId: operationChatSessionId,
        amount,
        destination,
        label,
        ...(kind === "internal" ? { source: input.source } : {}),
        createdAt: date,
        expiresAt: new Date(Date.parse(date) + CONFIRMATION_TTL_MS).toISOString(),
      };
      appendOperationChat(s, s.pending, "confirmation", session.chatSessionId);
    }
    if (input.kind === "cancel" && s.pending?.id === input.id) s.pending = null;
    if (input.kind === "requestOtp") {
      const p = s.pending;
      if (!p || p.id !== input.id || !requiresTransferOtp(p)) throw new Error(bankingErrors.expired);
      // Validate the latest recipient, amount, balance and operation deadline before issuing a code.
      executeVirtual(structuredClone(s), p.id, date, session.chatSessionId);
      if (!p.otp || Date.parse(p.otp.expiresAt) <= Date.parse(date) || p.otp.attempts >= OTP_MAX_ATTEMPTS) {
        const random = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
        p.otp = { code: String(100000 + random % 900000), expiresAt: new Date(Date.parse(date) + OTP_TTL_MS).toISOString(), attempts: 0 };
      }
    }
    if (input.kind === "confirm") {
      const pending = s.pending;
      if (!s.executed.includes(input.id ?? "") && pending && pending.id === input.id && requiresTransferOtp(pending)) {
        if (confirmationExpired(pending, Date.parse(date))) throw new Error(bankingErrors.expired);
        const error = checkTransferOtp(pending, input.otp, Date.parse(date));
        if (error) {
          if (pending.otp && input.otp) {
            pending.otp.attempts += 1;
            await saveDemo(session, s);
          }
          throw new Error(error);
        }
      }
      if (executeVirtual(s, input.id ?? "", date, session.chatSessionId))
        notify(`اكتملت العملية بنجاح. المرجع ${input.id?.slice(0, 8)}`);
    }
    if (input.kind === "selection") {
      const product = products.find((p) => p.id === input.destination);
      if (!product || !input.profile) throw new Error("اختاري منتجًا وملفًا ماليًا صالحًا");
      s.selectedProduct = product.id;
      s.profile = input.profile;
    }
    if (input.kind === "card") {
      s.pending = {
        id: crypto.randomUUID(),
        kind: "card",
        initiated_from: input.initiated_from ?? "app",
        chatSessionId: operationChatSessionId,
        amount: 0,
        destination: "3835",
        label: s.cardFrozen ? "إعادة تفعيل البطاقة •••• 3835" : "إيقاف البطاقة مؤقتًا •••• 3835",
        cardFrozen: !s.cardFrozen,
        createdAt: date,
        expiresAt: new Date(Date.parse(date) + CONFIRMATION_TTL_MS).toISOString(),
      };
      appendOperationChat(s, s.pending, "confirmation", session.chatSessionId);
    }
    if (input.kind === "profile" && input.profile) s.profile = input.profile;
    if (input.kind === "buffer") s.buffer = z.number().min(0).max(100000).parse(input.amount);
    if (input.kind === "submit") {
      const product = products.find((p) => p.id === input.destination);
      if (!product) throw new Error("المنتج غير موجود");
      if (input.id && s.applications.some((a) => a.id === input.id))
        return { ...s, demoRole: session.role, chatSessionId: session.chatSessionId };
      const a = assessProduct(s.profile, product);
      if (a.missing) throw new Error("يرجى استكمال صافي الدخل والتحقق من البيانات");
      const id = input.id ?? `FIN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      s.applications.unshift({
        id,
        customer: s.name,
        customerId: s.customer,
        product: product.id,
        initiated_from: input.initiated_from ?? "app",
        purpose: input.text ?? product.name,
        amount: s.profile.amount,
        months: s.profile.months,
        profile: s.profile,
        status: "بانتظار مراجعة الموظف",
        reason: "",
        date,
        audit: [`${date} — إرسال للمراجعة البشرية`],
      });
      notify(`تم إرسال الطلب ${id} للمراجعة، وليس موافقة ائتمانية.`);
    }
    if (input.kind === "customer") {
      const customer = z.enum(["A", "B", "C"]).parse(input.id);
      switchAccount(s, customer);
    }
  }
  try {
    await saveDemo(session, s);
  } catch (error) {
    if (!(error instanceof BankingConflictError) || input.kind !== "confirm") throw error;
    // Never replay a debit after a lost revision race. Read the winning document
    // to identify a completed duplicate or the actual changed-balance failure.
    const latest = await getDemoSession(true);
    if (latest.role !== "customer") throw new Error("انتقلي إلى حساب العميلة لإجراء العمليات");
    if (latest.state.executed.includes(input.id ?? ""))
      return { ...latest.state, demoRole: latest.role, chatSessionId: latest.chatSessionId };
    executeVirtual(structuredClone(latest.state), input.id ?? "", date, latest.chatSessionId);
    throw error;
  }
  return { ...s, demoRole: session.role, chatSessionId: session.chatSessionId };
}
export async function toolRead(name: string, args: Record<string, unknown>, s: BankState) {
  if (name === "getAccounts")
    return {
      balance: s.balance,
      savings: s.savings,
      currency: "SAR",
      currencyArabic: "ريال سعودي",
    };
  if (name === "getTransactions") return s.transactions;
  if (name === "searchBeneficiaries") {
    const { normalizeArabic } = await import("./engine");
    const query = normalizeArabic(z.string().parse(args["query"]));
    return accountBeneficiaries(s).filter(
      (b) =>
        b.id !== `demo-${s.customer}` && normalizeArabic(b.name + " " + b.nickname).includes(query),
    );
  }
  if (name === "getBills") return s.bills;
  if (name === "getCards") return { last: "3835", frozen: s.cardFrozen };
  if (name === "getFinancingCatalog") return products;
  if (name === "calculateAffordability")
    return assessProduct(
      s.profile,
      products.find((p) => p.id === s.selectedProduct),
    );
  if (name === "getApplications")
    return s.applications.filter((a) =>
      a.customerId ? a.customerId === s.customer : a.customer === s.name,
    );
  if (name === "calculateSavingsOpportunity") return savingsOpportunity(s);
  if (name === "detectPaymentShortfall") return shortfalls(s.balance, s.bills, s.buffer);
  throw new Error("أداة غير مدعومة");
}
