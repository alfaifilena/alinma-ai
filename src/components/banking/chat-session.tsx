import { createContext, useContext, useEffect, useRef, useCallback, useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import { newIntake, type IntakeState } from "@/lib/banking/chat-session";
import type { BankMessage } from "@/lib/banking/state";

type ChatSession = { sessionId: string; messages: BankMessage[]; setMessages: Dispatch<SetStateAction<BankMessage[]>>; intake: IntakeState; setIntake: Dispatch<SetStateAction<IntakeState>>; active: boolean; initialPendingId: string; isCurrent: () => boolean };
const Context = createContext<ChatSession | null>(null);
export function ChatSessionProvider({ sessionId, delivery, children, active = true, pendingId = "" }: { sessionId: string; customer: string; delivery: BankMessage[]; children: ReactNode; active?: boolean; pendingId?: string }) {
  const [messages, updateMessages] = useState<BankMessage[]>([]);
  const [intake, updateIntake] = useState<IntakeState>(newIntake);
  const alive = useRef(true);
  const initialPendingId = useRef(pendingId).current;
  const seen = useRef(new Set(delivery.map((message) => message.id)));
  const isCurrent = useCallback(() => alive.current && active, [active]);
  const setMessages = useCallback<Dispatch<SetStateAction<BankMessage[]>>>((next) => { if (isCurrent()) updateMessages(next); }, [isCurrent]);
  const setIntake = useCallback<Dispatch<SetStateAction<IntakeState>>>((next) => { if (isCurrent()) updateIntake(next); }, [isCurrent]);
  useEffect(() => {
    alive.current = true;
    try {
      // Remove legacy persisted chat only; never read it or touch banking drafts.
      for (const storage of [sessionStorage, localStorage]) {
        for (const key of Object.keys(storage)) if (key.startsWith("alinma-chat-")) storage.removeItem(key);
      }
    } catch { /* Conversation remains memory-only if storage is unavailable. */ }
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    const fresh = delivery.filter((message) => !seen.current.has(message.id));
    for (const message of delivery) seen.current.add(message.id);
    if (fresh.length) setMessages((previous) => [...previous, ...fresh]);
  }, [delivery, setMessages]);
  return <Context.Provider value={{ sessionId, messages, setMessages, intake, setIntake, active, initialPendingId, isCurrent }}>{children}</Context.Provider>;
}
export function useChatSession() {
  const value = useContext(Context);
  if (!value) throw new Error("Chat session provider required");
  return value;
}