import { accountSchema, initialState, accountBeneficiaries, type BankState } from "./state";
import { validateDebit, savingsOpportunity } from "./engine";
import { bankingErrors } from "./errors";
import { confirmationExpired } from "./confirmation";

export function appendOperationChat(
  s: BankState,
  operation: NonNullable<BankState["pending"]>,
  stage: "confirmation" | "result",
  chatSessionId?: string,
) {
  if (operation.initiated_from !== "chat") return;
  if (chatSessionId && operation.chatSessionId !== chatSessionId) return;
  s.messages.push({
    id: stage === "result" ? operation.id : `${operation.id}-confirmation`,
    role: "assistant",
    parts: [
      {
        type: "text",
        text:
          stage === "confirmation"
            ? `يرجى مراجعة وتأكيد العملية: ${operation.label}، ${operation.amount} ريال. لم تُنفذ العملية بعد.`
            : `اكتملت العملية بنجاح: ${operation.label}، ${operation.amount} ريال. الرصيد الجاري الآن ${s.balance} ريال، والادخار ${s.savings} ريال. المرجع ${operation.id.slice(0, 8)}.`,
      },
    ],
  });
}

export function demoAccount(id: string) {
  const account = accountSchema.parse(structuredClone(initialState));
  account.customer = id;
  account.name = id === "B" ? "نورة العتيبي" : id === "C" ? "سارة القحطاني" : "لينا الفيفي";
  account.balance = id === "B" ? 18400 : id === "C" ? 1150 : 24580.75;
  if (id === "B") Object.assign(account.profile, { amount: 120000, down: 24000, balloon: 20 });
  if (id === "C")
    Object.assign(account.profile, {
      net: 9000,
      gross: 10000,
      basic: 8000,
      housing: 1500,
      bank: 3200,
      familyLoan: 600,
      extra: 2000,
    });
  return account;
}
export function switchAccount(s: BankState, id: string) {
  if (s.customer === id) return;
  s.pending = null;
  s.accounts[s.customer] = accountSchema.parse(s);
  Object.assign(s, s.accounts[id] ?? demoAccount(id));
  delete s.accounts[id];
}
export function executeVirtual(s: BankState, id: string, date: string, chatSessionId?: string) {
  if (s.executed.includes(id)) return false;
  const p = s.pending;
  if (!p || p.id !== id) throw new Error(bankingErrors.expired);
  if (confirmationExpired(p, Date.parse(date))) throw new Error(bankingErrors.expired);
  if (p.kind === "card") {
    if (p.destination !== "3835" || p.cardFrozen === undefined || p.cardFrozen === s.cardFrozen)
      throw new Error(bankingErrors.card);
    s.cardFrozen = p.cardFrozen;
    appendOperationChat(s, p, "result", chatSessionId);
    s.executed.push(p.id);
    s.pending = null;
    s.notifications.unshift({
      id: p.id,
      text: s.cardFrozen ? "تم إيقاف البطاقة مؤقتًا" : "تم تفعيل البطاقة",
      date,
    });
    return true;
  }
  const fromSavings = p.kind === "protect" || (p.kind === "internal" && p.source === "savings");
  if (
    p.kind === "internal" &&
    (!p.source || !["current", "savings"].includes(p.destination) || p.source === p.destination)
  )
    throw new Error(bankingErrors.invalidAccount);
  if (
    (p.kind === "save" && p.destination !== "savings") ||
    (p.kind === "protect" && p.destination !== "current")
  )
    throw new Error(bankingErrors.invalidAccount);
  if (p.kind === "transfer" && !accountBeneficiaries(s).some((b) => b.id === p.destination))
    throw new Error(bankingErrors.beneficiary);
  if (
    p.source &&
    p.kind !== "internal" &&
    p.source !== (p.kind === "protect" ? "savings" : "current")
  )
    throw new Error(bankingErrors.invalidAccount);
  if (p.kind === "transfer" && p.destination === `demo-${s.customer}`)
    throw new Error("اختاري حسابًا آخر للتحويل");
  const bill = p.kind === "bill" ? s.bills.find((b) => b.id === p.destination) : undefined;
  if (p.kind === "bill" && bill?.paid) throw new Error(bankingErrors.paidBill);
  if (p.kind === "bill" && (!bill || bill.amount !== p.amount)) throw new Error(bankingErrors.bill);
  const source = fromSavings ? s.savings : s.balance;
  const remaining = validateDebit(source, p.amount);
  if (p.kind === "save") {
    const opportunity = savingsOpportunity(s);
    if (opportunity.suggested === null) throw new Error(bankingErrors.savingsMissing);
    if (p.amount > opportunity.suggested) throw new Error(bankingErrors.savingsLimit);
  }
  if (fromSavings) {
    s.savings = remaining;
    s.balance = Math.round((s.balance + p.amount) * 100) / 100;
  } else {
    s.balance = remaining;
    if (p.kind === "save" || p.kind === "internal")
      s.savings = Math.round((s.savings + p.amount) * 100) / 100;
    if (bill) bill.paid = true;
    if (p.kind === "transfer" && p.destination.startsWith("demo-")) {
      const targetId = p.destination.slice(5);
      const target = s.accounts[targetId] ?? demoAccount(targetId);
      target.balance = Math.round((target.balance + p.amount) * 100) / 100;
      target.transactions.unshift({
        id: p.id,
        name: `تحويل وارد من ${s.name}`,
        amount: p.amount,
        date,
        type: "transfer",
        initiated_from: p.initiated_from ?? "app",
      });
      target.notifications.unshift({
        id: p.id,
        text: `تحويل وارد بمبلغ ${p.amount} ريال`,
        date,
      });
      s.accounts[targetId] = target;
    }
  }
  s.transactions.unshift({
    id: p.id,
    name:
      p.kind === "save"
        ? "تحويل إلى الادخار"
        : p.kind === "protect"
          ? "تغطية المستحقات من الادخار"
          : p.label,
    amount: fromSavings ? p.amount : -p.amount,
    date,
    type: p.kind,
    initiated_from: p.initiated_from ?? "app",
    ...(p.kind === "internal"
      ? { source: p.source, destination: fromSavings ? ("current" as const) : ("savings" as const) }
      : {}),
  });
  s.executed.push(p.id);
  s.pending = null;
  appendOperationChat(s, p, "result", chatSessionId);
  return true;
}
