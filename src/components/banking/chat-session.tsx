import { createContext, useContext, useEffect, useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import { conversationSchema, newIntake, type IntakeState } from "@/lib/banking/chat-session";
import type { BankMessage } from "@/lib/banking/state";

type ChatSession = { sessionId: string; messages: BankMessage[]; setMessages: Dispatch<SetStateAction<BankMessage[]>>; intake: IntakeState; setIntake: Dispatch<SetStateAction<IntakeState>> };
const Context = createContext<ChatSession | null>(null);
export function ChatSessionProvider({ sessionId, customer, delivery, children }: { sessionId: string; customer: string; delivery: BankMessage[]; children: ReactNode }) {
  const [messages, setMessages] = useState<BankMessage[]>([]);
  const [intake, setIntake] = useState<IntakeState>(newIntake);
  const [ready, setReady] = useState(false);
  const key = `alinma-chat-${sessionId}-${customer}`;
  useEffect(() => {
    try {
      // A changed/ended server session cannot restore any old conversation.
      for (const old of Object.keys(sessionStorage)) if (old.startsWith("alinma-chat-") && !old.startsWith(`alinma-chat-${sessionId}-`)) sessionStorage.removeItem(old);
      const saved = conversationSchema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null"));
      if (saved.success) { setMessages(saved.data.messages); setIntake(saved.data.intake); }
    } catch { /* Memory-only fallback when storage is unavailable. */ }
    setReady(true);
  }, [key, sessionId]);
  useEffect(() => {
    if (!ready) return;
    try { sessionStorage.setItem(key, JSON.stringify({ messages, intake })); } catch { /* Memory-only session. */ }
  }, [key, ready, messages, intake]);
  useEffect(() => {
    if (delivery.length) setMessages((previous) => [...previous, ...delivery.filter((message) => !previous.some((old) => old.id === message.id))]);
  }, [delivery]);
  return <Context.Provider value={{ sessionId, messages, setMessages, intake, setIntake }}>{children}</Context.Provider>;
}
export function useChatSession() {
  const value = useContext(Context);
  if (!value) throw new Error("Chat session provider required");
  return value;
}