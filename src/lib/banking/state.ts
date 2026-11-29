import { z } from "zod";
import { defaultProfile, profileSchema } from "./engine";
export const beneficiarySchema = z.object({
  id: z.string(),
  name: z.string(),
  bank: z.string(),
  last: z.string(),
  nickname: z.string(),
});
export const beneficiaries = [
  { id: "demo-A", name: "لينا الفيفي", bank: "حساب داخلي", last: "4000", nickname: "لينا" },
  { id: "demo-B", name: "نورة العتيبي", bank: "حساب داخلي", last: "4001", nickname: "نورة" },
  { id: "demo-C", name: "سارة القحطاني", bank: "حساب داخلي", last: "4002", nickname: "سارة" },
  { id: "b1", name: "محمد أحمد", bank: "مصرف الإنماء", last: "4821", nickname: "محمد العائلة" },
  { id: "b2", name: "محمد أحمد", bank: "مصرف الراجحي", last: "7359", nickname: "محمد العمل" },
  { id: "b3", name: "محمد خالد", bank: "البنك الأهلي السعودي", last: "2914", nickname: "" },
  { id: "b4", name: "سارة عبدالله", bank: "مصرف الإنماء", last: "9024", nickname: "سارة" },
  { id: "b5", name: "نورة علي", bank: "مصرف الإنماء", last: "1182", nickname: "نورة" },
];
export const messageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.object({ type: z.literal("text"), text: z.string() })),
  tool: z.string().optional(),
  signature: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type BankMessage = z.infer<typeof messageSchema>;
const baseStateSchema = z.object({
  savedBeneficiaries: z.array(beneficiarySchema).default([]),
  name: z.string(),
  customer: z.string(),
  balance: z.number(),
  savings: z.number(),
  buffer: z.number(),
  profile: profileSchema,
  cardFrozen: z.boolean(),
  transactions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      amount: z.number(),
      date: z.string(),
      type: z.string(),
      initiated_from: z.enum(["chat", "app"]).optional(),
      source: z.enum(["current", "savings"]).optional(),
      destination: z.enum(["current", "savings"]).optional(),
    }),
  ),
  bills: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      amount: z.number(),
      due: z.string(),
      paid: z.boolean(),
    }),
  ),
  notifications: z.array(z.object({ id: z.string(), text: z.string(), date: z.string() })),
  applications: z.array(
    z.object({
      id: z.string(),
      customer: z.string(),
      customerId: z.string().optional(),
      product: z.string(),
      initiated_from: z.enum(["chat", "app"]).optional(),
      purpose: z.string(),
      amount: z.number(),
      months: z.number(),
      profile: profileSchema,
      status: z.string(),
      reason: z.string(),
      date: z.string(),
      audit: z.array(z.string()),
    }),
  ),
  messages: z.array(messageSchema),
  pending: z
    .object({
      id: z.string(),
      kind: z.enum(["transfer", "bill", "save", "protect", "card", "internal"]),
      initiated_from: z.enum(["chat", "app"]).optional(),
      source: z.enum(["current", "savings"]).optional(),
      amount: z.number(),
      chatSessionId: z.string().optional(),
      destination: z.string(),
      label: z.string(),
      createdAt: z.string().optional(),
      expiresAt: z.string().optional(),
      cardFrozen: z.boolean().optional(),
      otp: z.object({ code: z.string().regex(/^\d{6}$/), expiresAt: z.string(), attempts: z.number().int().min(0) }).optional(),
    })
    .nullable(),
  executed: z.array(z.string()),
  selectedProduct: z.string().optional(),
});
export const accountSchema = baseStateSchema.omit({ applications: true });
export const stateSchema = baseStateSchema.extend({
  accounts: z.record(accountSchema).default({}),
});
export type BankState = z.infer<typeof stateSchema>;
export function accountBeneficiaries(state: Pick<BankState, "savedBeneficiaries">) {
  return [...beneficiaries, ...state.savedBeneficiaries];
}
export const initialState: BankState = {
  savedBeneficiaries: [],
  name: "لينا الفيفي",
  customer: "A",
  balance: 24580.75,
  savings: 7500,
  buffer: 3000,
  profile: defaultProfile,
  cardFrozen: false,
  transactions: [
    { id: "t1", name: "راتب شهر نوفمبر", amount: 12000, date: "2026-11-01", type: "income" },
    { id: "t2", name: "تموينات العثيم", amount: -235.5, date: "2026-11-18", type: "purchase" },
    {
      id: "t3",
      name: "تحويل إلى سارة عبدالله",
      amount: -500,
      date: "2026-11-17",
      type: "transfer",
    },
    { id: "t4", name: "STC — فاتورة الجوال", amount: -230, date: "2026-11-16", type: "bill" },
  ],
  bills: [
    { id: "electric", name: "فاتورة الكهرباء", amount: 345.8, due: "2026-11-22", paid: false },
    { id: "telecom", name: "فاتورة الاتصالات", amount: 230, due: "2026-11-25", paid: false },
    { id: "loan", name: "قسط التمويل الشخصي", amount: 1500, due: "2026-11-27", paid: false },
  ],
  notifications: [
    {
      id: "welcome",
      text: "مرحبًا لينا، يمكنك الآن متابعة خدمات حسابك.",
      date: "2026-11-19",
    },
  ],
  applications: [],
  messages: [],
  pending: null,
  executed: [],
  accounts: {},
};
