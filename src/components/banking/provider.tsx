import { createContext, useContext, useState, type ReactNode } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getBankState, bankingAction } from "@/lib/banking/banking.functions";
import type { z } from "zod";
import type { actionSchema } from "@/lib/banking/service.server";
export const bankOptions = {
  queryKey: ["bank-state"],
  queryFn: () => getBankState(),
  staleTime: 10000,
};
type State = Awaited<ReturnType<typeof getBankState>>;
const BankContext = createContext<{
  state: State;
  busy: boolean;
  act: (input: z.infer<typeof actionSchema>) => Promise<State | undefined>;
  refresh: () => Promise<void>;
} | null>(null);
export function BankProvider({ children }: { children: ReactNode }) {
  const { data: state } = useSuspenseQuery(bankOptions);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const action = useServerFn(bankingAction);
  async function act(input: z.infer<typeof actionSchema>) {
    setBusy(true);
    try {
      const result = await action({ data: input });
      queryClient.setQueryData(["bank-state"], result);
      return result;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر إتمام العملية");
      return undefined;
    } finally {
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
      {children}
    </BankContext.Provider>
  );
}
export function useBank() {
  const context = useContext(BankContext);
  if (!context) throw new Error("BankProvider required");
  return context;
}
