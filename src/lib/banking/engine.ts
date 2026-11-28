import { z } from "zod";
import { bankingErrors } from "./errors";
export const money = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "غير متاح"
    : new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
        n,
      );
export const normalizeArabic = (s: string) =>
  s
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
export const expenseFields = [
  ["food", "الأغذية"],
  ["rent", "إيجار السكن"],
  ["domestic", "العمالة المنزلية"],
  ["education", "التعليم"],
  ["health", "الرعاية الصحية"],
  ["transport", "النقل"],
  ["telecom", "الاتصالات"],
  ["insurance", "تأمين الفرد والمنزل والسيارة"],
  ["other", "مصاريف أخرى"],
  ["future", "مصاريف مستقبلية متكررة"],
  ["abroad", "العائلة في الخارج"],
] as const;
export const profileSchema = z.object({
  sector: z.string().max(80),
  nationality: z.string().max(80),
  employerCategory: z.string().max(80),
  employer: z.string().max(100),
  basic: z.number().min(0).max(1000000),
  housing: z.number().min(0).max(1000000),
  transport: z.number().min(0).max(1000000),
  allowances: z.number().min(0).max(1000000),
  gross: z.number().min(0).max(1000000),
  net: z.number().min(0).max(1000000),
  extra: z.number().min(0).max(1000000),
  extraVerified: z.boolean(),
  extraNotes: z.string().max(500),
  employerLoan: z.number().min(0),
  familyLoan: z.number().min(0),
  otherLoan: z.number().min(0),
  bank: z.number().min(0),
  otherBank: z.number().min(0),
  expenses: z.record(z.number().min(0).max(1000000)),
  oneTime: z.number().min(0),
  amount: z.number().min(1).max(10000000),
  months: z.number().int().min(1).max(360),
  rate: z.number().min(0).max(30),
  threshold: z.number().min(1).max(80),
  down: z.number().min(0),
  balloon: z.number().min(0).max(100),
  requestedInstallment: z.number().min(0).max(1000000).nullable().optional(),
});
export type FinancialProfile = z.infer<typeof profileSchema>;
export const defaultProfile: FinancialProfile = {
  sector: "حكومي",
  nationality: "سعودية",
  employerCategory: "الفئة أ",
  employer: "وزارة الصحة",
  basic: 10000,
  housing: 2500,
  transport: 500,
  allowances: 0,
  gross: 13000,
  net: 12000,
  extra: 1000,
  extraVerified: false,
  extraNotes: "دخل إضافي غير موثق",
  employerLoan: 0,
  familyLoan: 200,
  otherLoan: 0,
  bank: 1500,
  otherBank: 0,
  expenses: {
    food: 1200,
    rent: 2000,
    domestic: 0,
    education: 300,
    health: 200,
    transport: 450,
    telecom: 250,
    insurance: 200,
    other: 400,
    future: 0,
    abroad: 0,
  },
  oneTime: 0,
  amount: 100000,
  months: 60,
  rate: 4.5,
  threshold: 33.3,
  down: 0,
  balloon: 0,
};
export function installment(principal: number, months: number, rate: number) {
  const r = rate / 1200;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - (1 + r) ** -months);
}
export function estimatePrincipalFromInstallment(payment: number, rate: number, months: number) {
  if (payment <= 0 || months <= 0) return 0;
  const r = rate / 100 / 12;
  return r <= 0 ? payment * months : (payment * (1 - Math.pow(1 + r, -months))) / r;
}
export function assess(p: FinancialProfile) {
  const missing =
    [
      p.gross,
      p.net,
      p.extra,
      p.employerLoan,
      p.familyLoan,
      p.otherLoan,
      p.bank,
      p.otherBank,
      p.requestedInstallment,
      p.months,
      p.rate,
      p.threshold,
      ...expenseFields.map(([k]) => p.expenses[k]),
    ].some((v) => typeof v !== "number" || !Number.isFinite(v) || v < 0) ||
    p.months <= 0 ||
    p.threshold <= 0;
  const gross = p.gross;
  const income = gross + p.extra;
  const living = expenseFields.reduce((s, [k]) => s + (p.expenses[k] ?? 0), 0);
  const nonBank = p.employerLoan + p.familyLoan + p.otherLoan;
  const existing = p.bank + p.otherBank + nonBank;
  const monthly = p.requestedInstallment ?? 0;
  const totalBankDebt = p.bank + p.otherBank + monthly;
  const commitments = totalBankDebt + nonBank;
  const dbr = income > 0 ? (commitments / income) * 100 : commitments > 0 ? 100 : 0;
  const surplus = income - living - existing - monthly;
  const capacity = Math.max(0, (income * p.threshold) / 100 - commitments);
  const principal = estimatePrincipalFromInstallment(capacity, p.rate, p.months);
  const status = missing
    ? "بيانات غير مكتملة"
    : income <= 0 || dbr > p.threshold
      ? "يتجاوز الحد المسموح"
      : surplus < 0 || dbr > p.threshold * 0.88
        ? "حدي / فائض محدود"
        : "مؤهل للتمويل";
  return {
    gross: missing ? null : gross,
    income: missing ? null : income,
    living: missing ? null : living,
    nonBank: missing ? null : nonBank,
    existing: missing ? null : existing,
    monthly: missing ? null : monthly,
    totalBankDebt: missing ? null : totalBankDebt,
    total: null,
    cost: null,
    dbr: missing ? null : dbr,
    surplus: missing ? null : surplus,
    capacity: missing ? null : capacity,
    principal: missing ? null : principal,
    financed: null,
    final: null,
    down: null,
    status,
    missing,
    available: !missing,
  };
}
export const safeSavings = (balance: number, upcoming: number, spending: number, buffer: number) =>
  Math.max(0, Math.floor((balance - upcoming - spending - buffer) / 50) * 50);
export function savingsOpportunity(s: {
  balance: number;
  buffer: number;
  profile: FinancialProfile;
  bills: { amount: number; paid: boolean }[];
}) {
  const expenses = expenseFields.map(([key]) => s.profile.expenses[key]);
  const obligations = [
    s.profile.bank,
    s.profile.otherBank,
    s.profile.employerLoan,
    s.profile.familyLoan,
    s.profile.otherLoan,
  ];
  const values = [
    ...expenses,
    ...obligations,
    s.balance,
    s.buffer,
    ...s.bills.map((bill) => bill.amount),
  ];
  if (values.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0))
    return {
      suggested: null,
      spending: null,
      upcoming: null,
      buffer: s.buffer,
      limitation: bankingErrors.savingsMissing,
    };
  const spending = [...expenses, ...obligations].reduce<number>(
    (sum, value) => sum + (value ?? 0),
    0,
  );
  const upcoming = s.bills.filter((bill) => !bill.paid).reduce((sum, bill) => sum + bill.amount, 0);
  return {
    suggested: safeSavings(s.balance, upcoming, spending, s.buffer),
    spending,
    upcoming,
    buffer: s.buffer,
    limitation:
      "تقدير محافظ وفق المصاريف والالتزامات المسجلة؛ تُحجز الفواتير أيضًا وقد تتداخل مع هذه المبالغ. لا يشمل مصاريف غير مسجلة أو توقعًا لموعد الدخل القادم.",
  };
}
export function shortfalls<T extends { amount: number; due: string; paid: boolean }>(
  balance: number,
  payments: T[],
  reserve: number,
) {
  let available = balance - reserve;
  return [...payments]
    .filter((p) => !p.paid)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map((p) => {
      available -= p.amount;
      return { ...p, shortfall: Math.max(0, -available) };
    });
}
export function validateDebit(balance: number, amount: number) {
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 10000000 ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001
  )
    throw new Error(bankingErrors.invalidAmount);
  if (!Number.isFinite(balance) || balance < 0) throw new Error(bankingErrors.unavailable);
  if (amount > balance) throw new Error(bankingErrors.insufficientBalance);
  return (Math.round(balance * 100) - Math.round(amount * 100)) / 100;
}
