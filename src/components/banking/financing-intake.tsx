import type { SetStateAction } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useFinancingFlow } from "./financing-flow";
import { useChatSession } from "./chat-session";
import type { IntakeState } from "@/lib/banking/chat-session";
import { products } from "@/lib/banking/catalog";
import { money } from "@/lib/banking/engine";
import { durationLimits } from "@/lib/banking/scenarios";
import {
  draftFromPreAssessment,
  needsDuration,
  parseAmount,
  preliminaryAssessment,
  type PreAnswers,
} from "@/lib/banking/pre-assessment";

type Line = { id: string; role: "user" | "assistant"; text: string };
type Stage = "idle" | "salary" | "bank" | "amount" | "months" | "result" | "closed";
const empty: PreAnswers = { salary: null, bankInstallments: null, amount: null, months: null };
const id = () => crypto.randomUUID();

/**
 * Guided, deterministic financing pre-assessment inside the assistant. Figures
 * come only from the customer's answers and the reference formulas; the model
 * is never asked to calculate or approve.
 */
export function useFinancingIntake(initialProduct?: string) {
  const { draft, setDraft } = useFinancingFlow();
  const navigate = useNavigate();
  const { intake, setIntake } = useChatSession();
  const { stage, answers, lines, productId } = intake;
  function update<K extends keyof IntakeState>(key: K, next: SetStateAction<IntakeState[K]>) {
    setIntake((previous) => ({ ...previous, [key]: typeof next === "function" ? (next as (value: IntakeState[K]) => IntakeState[K])(previous[key]) : next }));
  }
  const setStage = (next: Stage) => update("stage", next);
  const setAnswers = (next: SetStateAction<PreAnswers>) => update("answers", next);
  const setLines = (next: SetStateAction<Line[]>) => update("lines", next);
  const setProductId = (next: string) => update("productId", next);
  const foundProduct =
    products.find((p) => p.id === (productId || initialProduct || draft.productId));
  if (!foundProduct) throw new Error("Financing product required");
  const product = foundProduct;
  const say = (text: string) => setLines((l) => [...l, { id: id(), role: "assistant", text }]);
  const ask = {
    salary: "ما قيمة راتبك الشهري الإجمالي؟ (مثال: 15000)",
    bank: "ما مجموع أقساطك الشهرية الحالية لدى البنوك؟ أدخلي 0 إذا لم توجد أقساط.",
    amount: "ما مبلغ التمويل الذي ترغبين في الحصول عليه؟ (مثال: 120000)",
    months: (() => {
      const l = durationLimits(product);
      return `ما مدة السداد التي تفضلينها بالأشهر؟${l ? ` (بين ${l.min} و${l.max})` : ""}`;
    })(),
  };
  function start(userText?: string, product?: string) {
    update("paused", false);
    if (product) setProductId(product);
    const chosen = products.find((p) => p.id === (product || productId || draft.productId));
    setAnswers(empty);
    setLines((l) => [
      ...l,
      ...(userText ? [{ id: id(), role: "user" as const, text: userText }] : []),
      {
        id: id(),
        role: "assistant",
        text: `مرحبًا، سنبدأ بثلاثة أسئلة لتقديم تقييم أولي${chosen ? ` لـ«${chosen.name}»` : ""}، ثم مدة السداد عند الحاجة.\n\n${ask.salary}`,
      },
    ]);
    setStage("salary");
  }
  function answer(text: string) {
    setLines((l) => [...l, { id: id(), role: "user", text }]);
    const value = parseAmount(text);
    if (value === null) {
      say("تعذر قراءة القيمة. يرجى إدخال رقم صحيح، مثل 12000.");
      return;
    }
    if (stage === "salary") {
      setAnswers((a) => ({ ...a, salary: value }));
      setStage("bank");
      say(ask.bank);
    } else if (stage === "bank") {
      setAnswers((a) => ({ ...a, bankInstallments: value }));
      setStage("amount");
      say(ask.amount);
    } else if (stage === "amount") {
      if (value <= 0) return say("يجب أن يكون المبلغ أكبر من صفر.");
      const next = { ...answers, amount: value };
      setAnswers(next);
      if (needsDuration(product)) {
        setStage("months");
        say(ask.months);
      } else finish(next);
    } else if (stage === "months") {
      const l = durationLimits(product);
      if (!Number.isInteger(value) || (l && (value < l.min || value > l.max)))
        return say(`اختاري مدة بالأشهر${l ? ` بين ${l.min} و${l.max}` : ""}.`);
      finish({ ...answers, months: value });
    }
  }
  function finish(final: PreAnswers) {
    setAnswers(final);
    setStage("result");
    say("فيما يلي تقييمك الأولي.");
  }
  const result =
    stage === "result"
      ? preliminaryAssessment(answers, product, draft.profile.rate, draft.profile.threshold)
      : null;
  const active = !intake.paused && stage !== "idle" && stage !== "closed";
  const card =
    stage === "result" && result ? (
      <div className="panel space-y-2">
        <p className="font-semibold">تقييم مبدئي — {product.name}</p>
        {[
          ["الراتب الإجمالي", `${money(answers.salary)} ر.س`],
          ["أقساط البنوك الحالية", `${money(answers.bankInstallments)} ر.س`],
          ["المبلغ المطلوب", `${money(answers.amount)} ر.س`],
          ...(answers.months ? [["المدة", `${answers.months} شهرًا`]] : []),
          [
            "القسط التقديري",
            result.monthly === null ? "غير متاح — يلزم تسعير معتمد" : `${money(result.monthly)} ر.س`,
          ],
          [
            "نسبة الاستقطاع المتوقعة",
            result.dbr === null ? "غير متاح" : `${result.dbr.toFixed(1)}% من حد ${result.threshold}%`,
          ],
          ["القسط الإضافي المتاح ضمن الحد", `${money(result.capacity)} ر.س`],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-border py-1.5">
            <span className="text-muted-foreground">{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
        <p className="font-semibold text-primary">{result.status}</p>
        <p className="text-sm text-muted-foreground">
          تقدير أولي بمعدل افتراضي {result.rate}% وفق معادلات المرجع، دون المصاريف والالتزامات غير
          البنكية. يمكنك استكمال البيانات للحصول على تقييم مفصل.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            onClick={() => {
              setDraft(draftFromPreAssessment(draft, answers, product.id));
              setStage("closed");
              void navigate({ to: "/assessment" });
            }}
          >
            متابعة طلب التمويل
          </Button>
          <Button variant="outline" onClick={() => start(undefined, product.id)}>
            تعديل المعلومات
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setStage("closed");
              say("يمكنك متابعة طلب التمويل في الوقت المناسب لك.");
            }}
          >
            ليس الآن
          </Button>
        </div>
      </div>
    ) : null;
  return { active, stage, lines, start, answer, card };
}
