import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { FinancialProfile } from "@/lib/banking/engine";
import type { FinancingDraft } from "@/lib/banking/financing-flow";
import { Check } from "lucide-react";

type Flow = {
  draft: FinancingDraft;
  ready: boolean;
  setDraft: (next: FinancingDraft | ((previous: FinancingDraft) => FinancingDraft)) => void;
};
const Context = createContext<Flow | null>(null);
const initialDraft = (profile: FinancialProfile, productId?: string): FinancingDraft => ({
  profile: structuredClone(profile),
  productId: productId ?? "personal-1",
  purpose: "",
  contract: "",
  land: false,
  property: "",
  calculated: false,
  chosenMonths: null,
});

export function FinancingFlowProvider({
  children,
  customer,
  profile,
  productId,
}: {
  children: ReactNode;
  customer: string;
  profile: FinancialProfile;
  productId?: string | undefined;
}) {
  const [draft, setDraft] = useState(() => initialDraft(profile, productId));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`financing-draft-${customer}`);
      if (saved) {
        const value = JSON.parse(saved) as FinancingDraft;
        if (value.profile && typeof value.productId === "string") setDraft(value);
      }
    } catch {
      /* A blocked browser store still permits in-memory navigation. */
    }
    setReady(true);
  }, [customer]);
  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(`financing-draft-${customer}`, JSON.stringify(draft));
    } catch {
      /* Drafts remain usable in memory when storage is unavailable. */
    }
  }, [customer, draft, ready]);
  return <Context.Provider value={{ draft, setDraft, ready }}>{children}</Context.Provider>;
}

export function useFinancingFlow() {
  const flow = useContext(Context);
  if (!flow) throw new Error("FinancingFlowProvider required");
  return flow;
}

export function FinancingProgress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol
      aria-label="مراحل طلب التمويل"
      className="financing-progress"
    >
      {["بيانات التمويل", "النتائج والمقارنة", "إرسال الطلب"].map((label, index) => (
        <li
          key={label}
          aria-current={step === index + 1 ? "step" : undefined}
          className={step >= index + 1 ? "text-primary" : "text-muted-foreground"}
        >
          <span className="financing-progress-number" aria-hidden="true">{step > index + 1 ? <Check className="h-4 w-4" /> : index + 1}</span>
          <span className="hidden sm:inline">{label}</span>
          <span className="sm:hidden">{["البيانات", "المقارنة", "الإرسال"][index]}</span>
        </li>
      ))}
    </ol>
  );
}
