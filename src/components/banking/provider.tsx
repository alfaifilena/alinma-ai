import { createContext, useContext, useState, useRef, type ReactNode } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useLocation } from "@tanstack/react-router";
import { toast } from "sonner";
import { getBankState, bankingAction } from "@/lib/banking/banking.functions";
import type { z } from "zod";
import type { actionSchema } from "@/lib/banking/service.server";
import { FinancingFlowProvider } from "./financing-flow";
import { ChatSessionProvider } from "./chat-session";
import { bankingErrorMessage } from "@/lib/banking/errors";
export const bankOptions = {
  queryKey: ["bank-state"],
  queryFn: () => getBankState(),
  staleTime: 10000,
  refetchInterval: 3000,
};
type State = Awaited<ReturnType<typeof getBankState>>;
const BankContext = createContext<{
  state: State;
  busy: boolean;
  act: (
    input: z.infer<typeof actionSchema>,
    onFailure?: (message: string) => void,
  ) => Promise<State | undefined>;
  refresh: () => Promise<void>;
} | null>(null);
export function BankProvider({ children }: { children: ReactNode }) {
  const chatActive = useLocation({ select: (location) => location.pathname === "/assistant" });
  const [busy, setBusy] = useState(false);
  const { data: state } = useSuspenseQuery({
    ...bankOptions,
    refetchInterval: busy ? false : bankOptions.refetchInterval,
  });
  const queryClient = useQueryClient();
  const action = useServerFn(bankingAction);
  const inFlight = useRef(false);
  async function act(input: z.infer<typeof actionSchema>, onFailure?: (message: string) => void) {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setBusy(true);
    try {
      await queryClient.cancelQueries({ queryKey: ["bank-state"] });
      const result = await action({ data: input });
      queryClient.setQueryData(["bank-state"], result);
      return result;
    } catch (e) {
      const message = bankingErrorMessage(e);
      toast.error(message);
      onFailure?.(message);
      await queryClient.invalidateQueries({ queryKey: ["bank-state"] });
      return undefined;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <BankContext.Provider
      value={{
        state,
        busy,
        act,
        refresh: async () => {
          await queryClient.invalidateQueries({ queryKey: ["bank-state"] });
        },
      }}
    >
      <FinancingFlowProvider
        key={state.customer}
        customer={state.customer}
        profile={state.profile}
        productId={state.selectedProduct}
      >
        <ChatSessionProvider
          key={`${state.chatSessionId}-${state.customer}-${chatActive}`}
          sessionId={state.chatSessionId}
          customer={state.customer}
          delivery={state.messages}
          active={chatActive}
          pendingId={state.pending?.id ?? ""}
        >
          {children}
        </ChatSessionProvider>
      </FinancingFlowProvider>
    </BankContext.Provider>
  );
}
export function useBank() {
  const context = useContext(BankContext);
  if (!context) throw new Error("BankProvider required");
  return context;
}
