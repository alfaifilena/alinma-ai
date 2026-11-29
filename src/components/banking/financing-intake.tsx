import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CarFront, House, Landmark, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFinancingFlow } from "./financing-flow";
import { useChatSession } from "./chat-session";
import { newIntake, type IntakeState } from "@/lib/banking/chat-session";
import { categories, products } from "@/lib/banking/catalog";
import { money } from "@/lib/banking/engine";
import { categoryIndicators, draftFromPreAssessment, parseAmount, parseSalaryBasis } from "@/lib/banking/pre-assessment";

const id = () => crypto.randomUUID();
const question = {
  salary: "ما قيمة راتبك الشهري؟ وهل المبلغ قبل خصم التأمينات الاجتماعية أم بعده؟",
  bank: "كم يبلغ إجمالي أقساطك الشهرية الحالية لدى البنوك الأخرى؟",
  amount: "ما مبلغ التمويل الذي ترغب في الحصول عليه؟",
};
const categoryIcon = { personal: Landmark, estate: House, auto: CarFront };
type CategoryId = typeof categories[number]["id"];

/** Category-first, unpriced intake. Only an explicit catalog choice opens the detailed draft. */
export function useFinancingIntake(_initialProduct?: string) {
  const { draft, setDraft } = useFinancingFlow();
  const navigate = useNavigate();
  const { intake, setIntake } = useChatSession();
  const [filter, setFilter] = useState("");
  const { stage, answers, lines, categoryId, salaryBasis } = intake;
  const category = categories.find((item) => item.id === categoryId);
  const say = (text: string) => setIntake((previous) => ({ ...previous, lines: [...previous.lines, { id: id(), role: "assistant", text }] }));
  const setStage = (stage: IntakeState["stage"]) => setIntake((previous) => ({ ...previous, stage }));
  function start(userText?: string, _product?: string) {
    setFilter("");
    setIntake((previous) => ({ ...newIntake(), stage: "category", lines: [...previous.lines,
      ...(userText ? [{ id: id(), role: "user" as const, text: userText }] : []),
      { id: id(), role: "assistant", text: "مرحبًا بك في خدمة التمويل. يُرجى اختيار نوع التمويل الذي ترغب في الاستفسار عنه." },
    ] }));
  }
  function chooseCategory(categoryId: CategoryId) {
    setFilter("");
    setIntake((previous) => ({ ...newIntake(), categoryId, stage: "salary", lines: [...previous.lines,
      { id: id(), role: "user", text: categories.find((item) => item.id === categoryId)?.name ?? "" },
      { id: id(), role: "assistant", text: question.salary },
    ] }));
  }
  function chooseBasis(basis: "gross" | "net") {
    setIntake((previous) => ({ ...previous, salaryBasis: basis, stage: "bank" }));
    say(question.bank);
  }
  function answer(text: string) {
    if (stage === "category" || stage === "products") {
      say("يرجى الاختيار من البطاقات أدناه."); return;
    }
    setIntake((previous) => ({ ...previous, lines: [...previous.lines, { id: id(), role: "user", text }] }));
    if (stage === "salaryBasis") {
      const basis = parseSalaryBasis(text);
      if (basis) chooseBasis(basis); else say("هل الراتب قبل خصم التأمينات الاجتماعية أم بعده؟");
      return;
    }
    if (stage === "result") return;
    const value = parseAmount(text);
    if (value === null) { say("تعذر قراءة القيمة. يرجى إدخال رقم صحيح، مثل 12000."); return; }
    if (stage === "salary") {
      if (value <= 0) { say("يجب أن يكون الراتب أكبر من صفر."); return; }
      const basis = parseSalaryBasis(text);
      setIntake((previous) => ({ ...previous, answers: { ...previous.answers, salary: value }, salaryBasis: basis, stage: basis ? "bank" : "salaryBasis" }));
      say(basis ? question.bank : "هل المبلغ قبل خصم التأمينات الاجتماعية أم بعده؟");
    } else if (stage === "bank") {
      setIntake((previous) => ({ ...previous, answers: { ...previous.answers, bankInstallments: value }, stage: "amount" }));
      say(question.amount);
    } else if (stage === "amount") {
      if (value <= 0) { say("يجب أن يكون المبلغ أكبر من صفر."); return; }
      const needsMonths = categoryId !== "auto";
      setIntake((previous) => ({ ...previous, answers: { ...previous.answers, amount: value }, stage: needsMonths ? "months" : "result" }));
      say(needsMonths ? `ما مدة السداد المفضلة بالأشهر؟ (بين 12 و${categoryId === "estate" ? 300 : 60})` : "فيما يلي تقييمك الأولي.");
    } else if (stage === "months") {
      const max = categoryId === "estate" ? 300 : 60;
      if (!Number.isInteger(value) || value < 12 || value > max) { say(`اختاري مدة بالأشهر بين 12 و${max}.`); return; }
      setIntake((previous) => ({ ...previous, answers: { ...previous.answers, months: value }, stage: "result" }));
      say("فيما يلي تقييمك الأولي.");
    }
  }
  const indicators = categoryIndicators(answers, salaryBasis);
  const active = !intake.paused && stage !== "idle" && stage !== "closed";
  function cancel() {
    setIntake((previous) => ({ ...previous, stage: "closed", paused: false, lines: [...previous.lines, { id: id(), role: "assistant", text: "تم إلغاء العملية." }] }));
  }
  const card = intake.paused ? null : stage === "category" ? (
    <div role="group" aria-label="نوع التمويل" className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
      {categories.map((item) => {
        const Icon = categoryIcon[item.id];
        return <Button key={item.id} type="button" variant="outline" className="h-auto min-h-24 min-w-0 flex-col gap-2 whitespace-normal px-2 py-3 text-center" onClick={() => chooseCategory(item.id)}><Icon className="h-6 w-6 shrink-0" /><span>{item.name}</span></Button>;
      })}
    </div>
  ) : stage === "salaryBasis" ? (
    <div role="group" aria-label="نوع الراتب" className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={() => chooseBasis("gross")}>قبل خصم التأمينات</Button>
      <Button type="button" variant="outline" onClick={() => chooseBasis("net")}>بعد خصم التأمينات</Button>
    </div>
  ) : stage === "result" && category ? (
    <section className="space-y-3 rounded-md border border-border p-3" aria-label="التقييم المبدئي">
      <h3 className="font-semibold">تقييم مبدئي — {category.name}</h3>
      <dl className="space-y-2">
        {[[salaryBasis === "net" ? "الراتب بعد التأمينات" : "الراتب قبل التأمينات", `${money(answers.salary)} ر.س`], ["أقساط البنوك الأخرى", `${money(answers.bankInstallments)} ر.س`], ["المبلغ المطلوب", `${money(answers.amount)} ر.س`], ...(answers.months ? [["مدة السداد المفضلة", `${answers.months} شهرًا`]] : []), ["نسبة الأقساط الحالية إلى إجمالي الراتب", indicators.dbr === null ? "غير متاحة — يلزم إجمالي الراتب قبل التأمينات" : `${indicators.dbr.toFixed(1)}%`]].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2 border-b border-border py-1"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>
      <p className="text-sm text-muted-foreground">هذا التقييم مبدئي وليس قرارًا تمويليًا نهائيًا. لم يُحدد منتج أو عرض تسعير؛ لا يمكن حساب قسط المنتج أو المبلغ المؤهل الآن.</p>
      <p className="text-sm text-muted-foreground">يلزم للتقييم المفصل: {salaryBasis === "net" ? "إجمالي الراتب قبل التأمينات، " : ""}تفاصيل الدخل والمصاريف والالتزامات الأخرى، ومدة السداد وتسعير المنتج المختار.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => { setFilter(""); setStage("products"); }}>إكمال الطلب</Button>
        <Button type="button" variant="outline" onClick={() => chooseCategory(category.id)}>تعديل المعلومات</Button>
        <Button type="button" variant="ghost" onClick={() => setStage("closed")}>ليس الآن</Button>
      </div>
    </section>
  ) : stage === "products" && category ? (
    <section aria-label="منتجات التمويل" className="space-y-3">
      <h3 className="font-semibold">اختيار المنتج — {category.name}</h3>
      <label className="flex items-center gap-2"><Search className="h-4 w-4 shrink-0" /><input className="field min-w-0" aria-label="البحث في منتجات التمويل" placeholder="اسم المنتج" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
      <div className="grid gap-2 sm:grid-cols-2">
        {products.filter((product) => product.category === categoryId && product.name.includes(filter)).map((product) => <Button key={product.id} type="button" variant="outline" className="h-auto min-w-0 flex-col items-start gap-1 whitespace-normal p-3 text-start" onClick={() => {
          if (!salaryBasis) return;
          setDraft(draftFromPreAssessment(draft, answers, product.id, salaryBasis));
          setStage("closed");
          void navigate({ to: "/assessment" });
        }}><span className="font-semibold">{product.name}</span><span className="text-sm text-muted-foreground">{product.description} · {product.verification}</span></Button>)}
      </div>
      {products.filter((product) => product.category === categoryId && product.name.includes(filter)).length === 0 && <p className="text-muted-foreground">لا توجد منتجات مطابقة.</p>}
      <Button type="button" variant="ghost" onClick={() => start()}>تغيير نوع التمويل</Button>
    </section>
  ) : null;
  return { active, stage, lines, start, answer, cancel, card };
}
