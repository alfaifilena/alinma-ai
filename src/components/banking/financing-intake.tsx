import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useFinancingFlow } from "./financing-flow";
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
  const [stage, setStage] = useState<Stage>("idle");
  const [answers, setAnswers] = useState<PreAnswers>(empty);
  const [lines, setLines] = useState<Line[]>([]);
  const [productId, setProductId] = useState(initialProduct ?? "");
  const product =
    products.find((p) => p.id === (productId || draft.productId)) ?? products[0]!;
  const say = (text: string) => setLines((l) => [...l, { id: id(), role: "assistant", text }]);
  const ask: Record<string, string> = {
    salary: "كم راتبك الشهري الإجمالي؟ (مثال: 15000)",
    bank: "كم مجموع أقساطك الشهرية الحالية مع البنوك الأخرى؟ اكتبي 0 إذا ما عندك.",
    amount: `كم مبلغ التمويل اللي تحتاجينه؟ (مثال: 120000)`,
    months: (() => {
      const l = durationLimits(product);
      return `آخر سؤال: كم مدة السداد اللي تفضلينها بالأشهر؟${l ? ` (بين ${l.min} و${l.max})` : ""}`;
    })(),
  };
  function start(userText?: string, product?: string) {
    if (product) setProductId(product);
    const chosen = products.find((p) => p.id === (product || productId || draft.productId));
    setAnswers(empty);
    setLines((l) => [
      ...l,
      ...(userText ? [{ id: id(), role: "user" as const, text: userText }] : []),
      {
        id: id(),
        role: "assistant",
        text: `حيّاك! بسألك ٣ أسئلة سريعة عشان أعطيك تقييمًا مبدئيًا${chosen ? ` لـ«${chosen.name}»` : ""}.\n\n${ask["salary"]}`,
      },
    ]);
    setStage("salary");
  }
  function answer(text: string) {
    setLines((l) => [...l, { id: id(), role: "user", text }]);
    const value = parseAmount(text);
    if (value === null) {
      say("ما قدرت أقرأ الرقم. اكتبيه بالأرقام لو سمحتي، مثل 12000.");
      return;
    }
    if (stage === "salary") {
      setAnswers((a) => ({ ...a, salary: value }));
      setStage("bank");
      say(ask["bank"]!);
    } else if (stage === "bank") {
      setAnswers((a) => ({ ...a, bankInstallments: value }));
      setStage("amount");
      say(ask["amount"]!);
    } else if (stage === "amount") {
      if (value <= 0) return say("المبلغ لازم يكون أكبر من صفر.");
      const next = { ...answers, amount: value };
      setAnswers(next);
      if (needsDuration(product)) {
        setStage("months");
        say(ask["months"]!);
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
    say("هذا تقييمك المبدئي 👇");
  }
  const result =
    stage === "result"
      ? preliminaryAssessment(answers, product, draft.profile.rate, draft.profile.threshold)
      : null;
  const active = stage !== "idle" && stage !== "closed";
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
          البنكية. ليس موافقة تمويلية؛ القرار النهائي للموظف المختص.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            onClick={() => {
              setDraft(draftFromPreAssessment(draft, answers, product.id));
              setStage("closed");
              void navigate({ to: "/assessment" });
            }}
          >
            أبغى أكمل طلب التمويل
          </Button>
          <Button variant="outline" onClick={() => start(undefined, product.id)}>
            تعديل المعلومات
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setStage("closed");
              say("ولا يهمك، متى ما حبيتي نكمل أنا موجود.");
            }}
          >
            مو الحين
          </Button>
        </div>
      </div>
    ) : null;
  return { active, stage, lines, start, answer, card };
}
