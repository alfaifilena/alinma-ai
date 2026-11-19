import { z } from "zod";
export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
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
export function installment(principal: number, months: number, rate: number, final = 0) {
  const r = rate / 1200;
  if (r === 0) return Math.max(0, (principal - final) / months);
  const factor = (1 + r) ** months;
  return Math.max(0, ((principal - final / factor) * r) / (1 - 1 / factor));
}
export function assess(
  p: FinancialProfile,
  amount = p.amount,
  months = p.months,
  auto = false,
  twoPayment = false,
  estate = false,
) {
  const gross = p.basic + p.housing + p.transport + p.allowances;
  const income = p.net + (p.extraVerified ? p.extra : 0);
  const living = expenseFields.reduce((s, [k]) => s + (p.expenses[k] ?? 0), 0);
  const nonBank = p.employerLoan + p.familyLoan + p.otherLoan;
  const existing = p.bank + p.otherBank + nonBank;
  const down = auto || estate ? p.down : 0;
  const final = auto ? (amount * (twoPayment ? p.balloon || 50 : p.balloon)) / 100 : 0;
  const adjustedDown = twoPayment ? amount - final : down;
  const financed = Math.max(0, amount - adjustedDown);
  // Deferred-principal structures pay the entered nominal profit monthly;
  // principal is paid at maturity. No administrative fees are assumed.
  const monthly = twoPayment
    ? (financed * p.rate) / 1200
    : installment(financed, months, p.rate, final);
  const total = monthly * months + adjustedDown + final;
  const cost = total - amount;
  const dbr = income > 0 ? ((existing + monthly) / income) * 100 : 0;
  const surplus = income - living - existing - monthly;
  const capacity = Math.max(
    0,
    Math.min((income * p.threshold) / 100 - existing, income - living - existing),
  );
  const principal =
    p.rate === 0
      ? capacity * months
      : (capacity * (1 - (1 + p.rate / 1200) ** -months)) / (p.rate / 1200);
  const missing =
    p.net <= 0 ||
    p.net > p.gross ||
    p.gross < gross ||
    months < 1 ||
    amount <= 0 ||
    adjustedDown < 0 ||
    adjustedDown > amount ||
    final > financed;
  const status = missing
    ? "بيانات غير مكتملة"
    : surplus < 0 || dbr > p.threshold
      ? "قدرة مالية محدودة"
      : surplus < 1000
        ? "يحتاج مراجعة"
        : "تقييم أولي مناسب";
  return {
    gross,
    income,
    living,
    nonBank,
    existing,
    monthly,
    total,
    cost,
    dbr,
    surplus,
    capacity,
    principal,
    financed,
    final,
    down: adjustedDown,
    status,
    missing,
  };
}
export const safeSavings = (balance: number, upcoming: number, spending: number, buffer: number) =>
  Math.max(0, Math.floor((balance - upcoming - spending - buffer) / 50) * 50);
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
  z.number().positive().finite().parse(amount);
  if (amount > balance) throw new Error("الرصيد المتاح لا يكفي لهذه العملية");
  return Math.round((balance - amount) * 100) / 100;
}
