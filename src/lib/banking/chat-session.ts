import { z } from "zod";
import { messageSchema, type BankState } from "./state";

export const intakeSchema = z.object({
  stage: z.enum(["idle", "category", "salary", "salaryBasis", "bank", "amount", "months", "result", "products", "closed"]),
  answers: z.object({ salary: z.number().nullable(), bankInstallments: z.number().nullable(), amount: z.number().nullable(), months: z.number().nullable() }),
  lines: z.array(z.object({ id: z.string(), role: z.enum(["user", "assistant"]), text: z.string() })),
  productId: z.string(),
  categoryId: z.enum(["personal", "estate", "auto"]).nullable().default(null),
  salaryBasis: z.enum(["gross", "net"]).nullable().default(null),
  paused: z.boolean().optional(),
});
export type IntakeState = z.infer<typeof intakeSchema>;
export const newIntake = (): IntakeState => ({ stage: "idle", answers: { salary: null, bankInstallments: null, amount: null, months: null }, lines: [], productId: "", categoryId: null, salaryBasis: null });
export const conversationSchema = z.object({ messages: z.array(messageSchema), intake: intakeSchema });
export const chatRequestSchema = z.object({
  text: z.string().trim().min(1).max(3000),
  sessionId: z.string().max(100),
  messages: z.array(messageSchema.extend({
    id: z.string().min(1).max(100),
    tool: z.string().max(100).optional(),
    parts: z.array(z.object({ type: z.literal("text"), text: z.string().max(24000) }).strict()).min(1).max(20),
  }).strict().refine((message) => message.role !== "assistant" || Boolean(message.signature), {
    message: "Assistant history requires an authenticated reply",
  })).max(100),
});

/** Conversation content must never enter the durable banking document. */
export function withoutConversation(state: BankState): BankState {
  return { ...state, messages: [], accounts: Object.fromEntries(Object.entries(state.accounts).map(([id, account]) => [id, { ...account, messages: [] }])) };
}