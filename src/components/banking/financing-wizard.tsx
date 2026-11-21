import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { Calculator, ChevronDown, Pencil, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBank } from "./provider";
import { Heading } from "./shell";
import { FinancingProgress, useFinancingFlow } from "./financing-flow";
import { products, type Product } from "@/lib/banking/catalog";
import { expenseFields, installment, money, type FinancialProfile } from "@/lib/banking/engine";
import { durationLimits } from "@/lib/banking/scenarios";
import {
  editFinancingDraft,
  calculateFinancingDraft,
  financingErrors,
  stepErrors,
  stepOfField,
  wizardSteps,
} from "@/lib/banking/financing-flow";

type NumKey = Exclude<{
  [K in keyof FinancialProfile]: FinancialProfile[K] extends number | null | undefined ? K : never;
}[keyof FinancialProfile], undefined>;
const expenseGroups: { title: string; keys: string[] }[] = [
  { title: "السكن والمعيشة", keys: ["food", "rent", "domestic"] },
  { title: "الأسرة والتعليم والصحة", keys: ["education", "health", "abroad"] },
  { title: "التنقل والاتصالات والتأمين", keys: ["transport", "telecom", "insurance"] },
  { title: "مصاريف أخرى ومستقبلية", keys: ["other", "future"] },
];
const expenseLabel = (key: string) => expenseFields.find(([k]) => k === key)?.[1] ?? key;
const shown = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? money(v) : "غير مدخل");

type FieldContext = {
  p: FinancialProfile;
  errors: Record<string, string>;
  update: (key: keyof FinancialProfile, value: unknown) => void;
  prefilled: Set<string>;
};
const FieldCtx = createContext<FieldContext | null>(null);
function Field({ k, label, hint, optional }: { k: NumKey; label: string; hint?: string; optional?: boolean }) {
  const context = useContext(FieldCtx);
  if (!context) throw new Error("Field provider required");
  const { p, errors, update, prefilled } = context;
  return (
    <label>
      <span className="field-label">
        {label}
        {optional && <span className="text-muted-foreground"> (اختياري)</span>}
        {prefilled.has(k) && (
          <span className="ms-2 inline-flex items-center gap-1 text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            من المحادثة
          </span>
        )}
      </span>
      <input
        className="field"
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        aria-label={label}
        aria-invalid={!!errors[k]}
        placeholder={hint ?? "مثال: 0"}
        value={typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : ""}
        onChange={(e) => update(k, e.target.value === "" ? NaN : Number(e.target.value))}
      />
      {errors[k] && <span className="mt-1 block text-sm text-destructive">{errors[k]}</span>}
    </label>
  );
}
function Select({ k, label, options }: { k: "sector" | "nationality" | "employerCategory"; label: string; options: string[] }) {
  const context = useContext(FieldCtx);
  if (!context) throw new Error("Field provider required");
  const { p, update } = context;
  return (
    <label>
      <span className="field-label">{label}</span>
      <select className="field" aria-label={label} value={p[k]} onChange={(e) => update(k, e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

export function Assessment({ product }: { product?: Product }) {
  const { busy } = useBank();
  const { draft, setDraft, ready } = useFinancingFlow();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [calculationError, setCalculationError] = useState("");
  useEffect(() => {
    if (ready && product && draft.productId !== product.id)
      setDraft((previous) => editFinancingDraft(previous, { productId: product.id }));
  }, [ready, product?.id]);
  const step = Math.min(5, Math.max(1, draft.wizardStep ?? 1));
  const p = draft.profile;
  const selected = products.find((item) => item.id === draft.productId);
  if (!selected) return <Heading title="المنتج غير موجود" />;
  const limits = durationLimits(selected);
  const prefilled = new Set(draft.prefilled ?? []);
  const goTo = (next: number) => {
    setDraft((previous) => ({ ...previous, wizardStep: next }));
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };
  const change = (next: Partial<typeof draft>) =>
    setDraft((previous) => ({ ...editFinancingDraft(previous, next), wizardStep: previous.wizardStep ?? 1 }));
  const update = (key: keyof FinancialProfile, value: unknown) =>
    setDraft((previous) => ({
      ...editFinancingDraft(previous, { profile: { ...previous.profile, [key]: value } }),
      wizardStep: previous.wizardStep ?? 1,
    }));
  // The requested installment is derived with the reference amortization helper
  // when the product has a supported range; otherwise the customer enters it.
  const withInstallment = () => {
    if (!limits) return draft;
    const ok = Number.isFinite(p.amount) && p.amount > 0 && Number.isFinite(p.rate) && Number.isInteger(p.months) && p.months > 0;
    return { ...draft, profile: { ...p, requestedInstallment: ok ? installment(p.amount, p.months, p.rate) : null } };
  };
  const validate = () => financingErrors(withInstallment(), selected);
  function next() {
    const errs = stepErrors(validate(), step);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    goTo(step + 1);
  }
  async function calculate() {
    if (!selected) return;
    const full = withInstallment();
    const errs = financingErrors(full, selected);
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Math.min(...Object.keys(errs).map(stepOfField));
      goTo(first);
      return;
    }
    setCalculationError("");
    try {
      setDraft(calculateFinancingDraft(full, selected));
      await navigate({ to: "/financing/results" });
    } catch (error) {
      setCalculationError(error instanceof Error ? error.message : "تعذر حساب الخيارات. يرجى المحاولة مجددًا.");
    }
  }
  const breakdown = [p.basic, p.housing, p.transport, p.allowances];
  const breakdownSum = breakdown.every(Number.isFinite) ? breakdown.reduce((a, b) => a + b, 0) : null;
  const sections: Record<number, ReactNode> = {
    1: (
      <>
        <div className="form-grid">
          <Select k="sector" label="قطاع العمل" options={["حكومي", "شبه حكومي", "خاص", "عسكري", "عمل حر", "متقاعد"]} />
          <label>
            <span className="field-label">جهة العمل</span>
            <input className="field" aria-label="جهة العمل" placeholder="مثال: وزارة الصحة" maxLength={100} value={p.employer} onChange={(e) => update("employer", e.target.value)} />
          </label>
          <Select k="employerCategory" label="فئة جهة العمل" options={["الفئة أ", "الفئة ب", "الفئة ج"]} />
          <Select k="nationality" label="الجنسية" options={["سعودية", "خليجية", "مقيمة"]} />
        </div>
        <h3 className="mb-3 mt-7 font-semibold">تفاصيل التمويل</h3>
        <label className="mb-5 block">
          <span className="field-label">منتج التمويل</span>
          <select className="field" aria-label="منتج التمويل" value={draft.productId} onChange={(e) => change({ productId: e.target.value })}>
            {products.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <div className="form-grid">
          <Field k="amount" label={selected.category === "auto" ? "سعر السيارة" : selected.category === "estate" ? "قيمة العقار / ميزانية البناء" : "المبلغ المطلوب"} hint="مثال: 120000" />
          <Field k="months" label={limits ? `مدة السداد المفضلة (${limits.min}–${limits.max} شهرًا)` : "مدة السداد المفضلة بالأشهر"} hint="مثال: 48" />
          <Field k="rate" label="معدل ربح اسمي افتراضي % (ليس APR)" />
          <Field k="threshold" label="حد الاستقطاع الافتراضي %" />
          {!limits && <Field k="requestedInstallment" label="القسط الشهري من العرض المقدم" hint="من عرض التسعير المعتمد" />}
        </div>
        {!limits && (
          <p className="mt-3 text-sm text-muted-foreground">
            لا يتوفر نموذج تسعير معتمد لهذا المنتج؛ أدخلي القسط من عرض فعلي، ولن نحسبه نيابة عنك.
          </p>
        )}
        <label className="mt-5 block">
          <span className="field-label">الغرض من التمويل <span className="text-muted-foreground">(اختياري)</span></span>
          <input className="field" maxLength={200} placeholder="مثال: شراء سيارة" value={draft.purpose} onChange={(e) => change({ purpose: e.target.value })} />
        </label>
        {selected.existing && (
          <label className="mt-5 block">
            <span className="field-label">تفاصيل العقد القائم</span>
            <input className="field" aria-invalid={!!errors["contract"]} maxLength={500} placeholder="رقم العقد، الرصيد، القسط، المدة المتبقية" value={draft.contract} onChange={(e) => change({ contract: e.target.value })} />
            {errors["contract"] && <span className="mt-1 block text-sm text-destructive">{errors["contract"]}</span>}
          </label>
        )}
        {selected.category === "estate" && (
          <>
            <label className="mt-5 flex items-center gap-2">
              <input type="checkbox" checked={draft.land} onChange={(e) => change({ land: e.target.checked })} />
              ملكية الأرض متحققة في السيناريو
            </label>
            <label className="mt-4 block">
              <span className="field-label">بيانات العقار <span className="text-muted-foreground">(اختياري)</span></span>
              <input className="field" maxLength={500} value={draft.property} onChange={(e) => change({ property: e.target.value })} />
            </label>
          </>
        )}
      </>
    ),
    2: (
      <>
        <div className="form-grid">
          <Field k="basic" label="الراتب الأساسي" hint="مثال: 10000" />
          <Field k="housing" label="بدل السكن" />
          <Field k="transport" label="بدل النقل" />
          <Field k="allowances" label="بدلات أخرى" />
          <Field k="gross" label="إجمالي الراتب" hint="الأساسي + البدلات" />
          <Field k="net" label="الراتب بعد التأمينات الاجتماعية" />
          <Field k="extra" label="مصادر دخل أخرى" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" disabled={breakdownSum === null} onClick={() => update("gross", breakdownSum)}>
            اعتماد مجموع التفصيل كإجمالي
          </Button>
          {breakdownSum !== null && Number.isFinite(p.gross) && breakdownSum !== p.gross && (
            <span className="text-sm text-warning">مجموع التفصيل ({money(breakdownSum)}) لا يطابق الإجمالي.</span>
          )}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          نحتسب الدخل مرة واحدة: إجمالي الراتب + الدخل الآخر. التفصيل والراتب بعد التأمينات للعرض ولا يُضافان مرة ثانية.
        </p>
        {p.extra > 0 && (
          <>
            <label className="mt-4 block">
              <span className="field-label">تفاصيل الدخل الآخر <span className="text-muted-foreground">(اختياري)</span></span>
              <input className="field" maxLength={100} value={p.extraNotes} onChange={(e) => update("extraNotes", e.target.value)} />
            </label>
            <label className="mt-3 flex items-center gap-2">
              <input type="checkbox" checked={p.extraVerified} onChange={(e) => update("extraVerified", e.target.checked)} />
              الدخل الآخر موثق
            </label>
          </>
        )}
      </>
    ),
    3: (
      <div className="form-grid">
        <Field k="bank" label="أقساط البنوك الحالية" />
        <Field k="otherBank" label="التزامات بنكية موثقة أخرى" />
        <Field k="employerLoan" label="قرض من جهة العمل" />
        <Field k="familyLoan" label="سلفة من الأقارب أو الأصدقاء" />
        <Field k="otherLoan" label="التزامات غير بنكية أخرى" />
      </div>
    ),
    4: (
      <div className="space-y-3">
        {expenseGroups.map((group, index) => {
          const missing = group.keys.filter((k) => !Number.isFinite(p.expenses[k])).length;
          const hasError = group.keys.some((k) => errors[`expenses.${k}`]);
          return (
            <details key={group.title} open={index === 0 || hasError} className="rounded-md border border-border p-4">
              <summary className="flex cursor-pointer items-center justify-between gap-3 font-semibold">
                {group.title}
                <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  {missing ? `${missing} متبقية` : "مكتملة"}
                  <ChevronDown className="h-4 w-4" />
                </span>
              </summary>
              <div className="form-grid mt-4">
                {group.keys.map((key) => (
                  <label key={key}>
                    <span className="field-label">{expenseLabel(key)}</span>
                    <input
                      className="field"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      aria-label={expenseLabel(key)}
                      aria-invalid={!!errors[`expenses.${key}`]}
                      placeholder="أدخلي 0 إن لم يوجد"
                      value={Number.isFinite(p.expenses[key]) ? p.expenses[key] : ""}
                      onChange={(e) => update("expenses", { ...p.expenses, [key]: e.target.value === "" ? NaN : Number(e.target.value) })}
                    />
                    {errors[`expenses.${key}`] && <span className="mt-1 block text-sm text-destructive">{errors[`expenses.${key}`]}</span>}
                  </label>
                ))}
                {group.keys.includes("future") && <Field k="oneTime" label="مصاريف لمرة واحدة (لا تدخل الاستقطاع)" />}
              </div>
            </details>
          );
        })}
      </div>
    ),
  };
  const review: [number, string, [string, string][]][] = [
    [1, wizardSteps[0], [
      ["القطاع", p.sector], ["جهة العمل", p.employer || "غير مدخل"], ["الفئة", p.employerCategory], ["الجنسية", p.nationality],
      ["المنتج", selected.name], ["المبلغ المطلوب", `${shown(p.amount)} ر.س`],
      ["المدة المفضلة", Number.isFinite(p.months) ? `${p.months} شهرًا` : "غير مدخل"], ["المعدل الافتراضي", `${p.rate}%`],
    ]],
    [2, wizardSteps[1], [["إجمالي الراتب", shown(p.gross)], ["بعد التأمينات", shown(p.net)], ["دخل آخر", shown(p.extra)]]],
    [3, wizardSteps[2], [["أقساط البنوك", shown(p.bank)], ["بنكية أخرى", shown(p.otherBank)], ["جهة العمل", shown(p.employerLoan)], ["الأقارب", shown(p.familyLoan)], ["غير بنكية أخرى", shown(p.otherLoan)]]],
    [4, wizardSteps[3], expenseFields.map(([k, l]) => [l, shown(p.expenses[k])] as [string, string])],
  ];
  return (
    <FieldCtx.Provider value={{ p, errors, update, prefilled }}>
      <FinancingProgress step={1} />
      <ol aria-label="أقسام الطلب" className="mb-6 grid grid-cols-5 gap-2">
        {wizardSteps.map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? "step" : undefined} className="text-center">
            <span className={`block h-1.5 rounded-full ${i + 1 <= step ? "bg-primary" : "bg-muted"}`} />
            <span className={`mt-2 hidden text-sm sm:block ${step === i + 1 ? "font-semibold text-primary" : "text-muted-foreground"}`}>{label}</span>
          </li>
        ))}
      </ol>
      <p className="mb-1 text-sm text-muted-foreground">الخطوة {step} من 5</p>
      <h2 className="mb-5 text-2xl font-bold">{wizardSteps[step - 1]}</h2>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (step < 5) next(); else void calculate(); }}>
        {step < 5 ? (
          sections[step]
        ) : (
          <div className="space-y-4">
            {review.map(([s, title, rows]) => (
              <section key={title} className="panel">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="font-semibold">{title}</h3>
                  <Button type="button" variant="ghost" size="sm" onClick={() => goTo(s)}>
                    <Pencil />
                    تعديل
                  </Button>
                </div>
                <dl className="grid gap-x-6 sm:grid-cols-2">
                  {rows.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 border-b border-border py-2">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className={v === "غير مدخل" ? "text-destructive" : "font-semibold"}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
        {Object.keys(errors).length > 0 && (
          <p role="alert" className="mt-4 text-destructive">أكملي الحقول المحددة قبل المتابعة.</p>
        )}
        {calculationError && <p role="alert" className="mt-4 text-destructive">{calculationError}</p>}
        <div className="mt-7 flex gap-3">
          {step > 1 && (
            <Button type="button" variant="outline" className="flex-1" onClick={() => { setErrors({}); goTo(step - 1); }}>
              السابق
            </Button>
          )}
          {step < 5 ? (
            <Button type="submit" className="flex-1" disabled={!ready}>التالي</Button>
          ) : (
            <Button type="submit" size="lg" className="flex-1" disabled={busy || !ready}>
              <Calculator />
              احسب خيارات التمويل
            </Button>
          )}
        </div>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        تُحفظ إجاباتك تلقائيًا. هل ترغبين في البدء بالمحادثة؟{" "}
        <Link className="text-primary underline" to="/assistant" search={{ flow: "financing" }}>تقييم مبدئي مع المساعد</Link>
      </p>
    </FieldCtx.Provider>
  );
}
