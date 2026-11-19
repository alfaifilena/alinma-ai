import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  Landmark,
  Car,
  Home,
  ChevronLeft,
  ArrowUpLeft,
  Calculator,
  ShieldCheck,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useBank } from "./provider";
import { Heading } from "./shell";
import { compareProducts, assessProduct, durationLimits } from "@/lib/banking/scenarios";
import { categories, products, type Product } from "@/lib/banking/catalog";
import { expenseFields, money, type FinancialProfile } from "@/lib/banking/engine";
import { referencePresets } from "@/lib/banking/reference-presets";
export function FinancingHome() {
  return (
    <>
      <Heading title="تمويل يناسب طموحك" subtitle="اختاري احتياجك، وخلّي الخطوة الجاية أوضح." />
      <div className="grid gap-5 md:grid-cols-3">
        {categories.map((c) => (
          <section className="category-item" key={c.id}>
            <div className="transaction-icon">
              {c.id === "estate" ? <Home /> : c.id === "auto" ? <Car /> : <Landmark />}
            </div>
            <h3>{c.name}</h3>
            <p className="mb-6 text-sm text-muted-foreground leading-7">{c.description}</p>
            <p className="mb-5 text-xs text-muted-foreground">
              {products.filter((p) => p.category === c.id).length} خيارات تمويلية
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/financing/category/$categoryId" params={{ categoryId: c.id }}>
                استكشفي الخيارات
                <ChevronLeft />
              </Link>
            </Button>
          </section>
        ))}
      </div>
      <div className="mt-8 flex items-start gap-3 border-t border-border py-6 text-xs leading-7 text-muted-foreground">
        <ShieldCheck className="h-5 w-5 shrink-0" />
        <p>
          المنتجات مستندة إلى فئات مصرف الإنماء. الأسعار والمعادلات افتراضية وغير ملزمة، والتوفر
          وشروط الأهلية تحتاج تحققًا من المصرف. لا يمثل التقييم موافقة ائتمانية.
        </p>
      </div>
      <Button asChild variant="ghost">
        <Link to="/assessment">
          <Calculator />
          تقييم الدخل والقدرة التمويلية
        </Link>
      </Button>
    </>
  );
}
export function ProductList({ categoryId }: { categoryId: string }) {
  const c = categories.find((c) => c.id === categoryId);
  return (
    <>
      <Heading
        title={c?.name ?? "خيارات التمويل"}
        subtitle="اختاري المنتج للتفاصيل والحسبة التجريبية."
      />
      <Button variant="link" asChild className="mb-4">
        <Link to="/financing">جميع الفئات</Link>
      </Button>
      <div className="grid gap-4 md:grid-cols-2">
        {products
          .filter((p) => p.category === categoryId)
          .map((p) => (
            <section key={p.id} className="category-item">
              <h3 className="!mt-0 !text-lg">{p.name}</h3>
              <p className="my-4 text-xs leading-6 text-muted-foreground">
                {p.existing ? "يتطلب تفاصيل التمويل أو العقد القائم." : p.description}
              </p>
              <p className="mb-5 text-[10px] text-muted-foreground">{p.verification}</p>
              <Button variant="outline" asChild>
                <Link to="/financing/product/$productId" params={{ productId: p.id }}>
                  التفاصيل والحاسبة
                  <ChevronLeft />
                </Link>
              </Button>
            </section>
          ))}
      </div>
    </>
  );
}
export function ProductDetail({ productId }: { productId: string }) {
  const product = products.find((p) => p.id === productId);
  if (!product) return <Heading title="المنتج غير موجود" />;
  return (
    <>
      <Heading title={product.name} subtitle={product.description} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button variant="link" asChild>
          <Link to="/financing/category/$categoryId" params={{ categoryId: product.category }}>
            عرض جميع الخيارات
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={product.url} target="_blank" rel="noreferrer">
            المصدر الرسمي
            <ArrowUpLeft />
          </a>
        </Button>
        <span className="subtle-label">{product.verification}</span>
      </div>
      <Assessment product={product} />
    </>
  );
}
export function Assessment({ product }: { product?: Product }) {
  const { state, act, busy } = useBank();
  const [p, setP] = useState<FinancialProfile>(state.profile);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(false);
  const [contract, setContract] = useState("");
  const [purpose, setPurpose] = useState("");
  const [land, setLand] = useState(false);
  const [choice, setChoice] = useState(product?.id ?? "personal-1");
  const [expanded, setExpanded] = useState<number[]>([]);
  const [preferredMonths, setPreferredMonths] = useState(state.profile.months);
  const [submitted, setSubmitted] = useState("");
  const [requestId, setRequestId] = useState("");
  useEffect(() => {
    const savedProduct = products.find((p) => p.id === state.selectedProduct);
    setChoice(product?.id ?? savedProduct?.id ?? "personal-1");
  }, [product, state.selectedProduct]);
  const selected = products.find((p) => p.id === choice);
  if (!selected) throw new Error("كتالوج التمويل غير متاح");
  const auto = selected.category === "auto";
  const refinance = selected.id === "auto-4";
  const result = assessProduct(p, selected);
  const scenarios = compareProducts(p, selected, preferredMonths);
  const chosenMonths =
    state.selectedProduct === selected.id &&
    state.profile.months === p.months &&
    state.profile.requestedInstallment === p.requestedInstallment &&
    state.profile.amount === p.amount &&
    state.profile.rate === p.rate
      ? state.profile.months
      : null;
  async function selectScenario(scenario: (typeof scenarios)[number], continueToReport = false) {
    if (!scenario.result.available || !scenario.result.pricingAvailable) return;
    const data = await act({
      kind: "selection",
      destination: scenario.product.id,
      profile: scenario.profile,
    });
    if (data) {
      setP(scenario.profile);
      setSaved(true);
      if (continueToReport) {
        setRequestId(`FIN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
        setReview(true);
      }
    }
  }
  const update = (key: keyof FinancialProfile, value: unknown) => {
    setP((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    if (key === "months" && typeof value === "number") setPreferredMonths(value);
  };
  const num = (key: keyof FinancialProfile, label: string) => (
    <label key={key}>
      <span className="field-label">{label}</span>
      <input
        className="field"
        type="number"
        min="0"
        step="any"
        value={typeof p[key] === "number" && Number.isFinite(p[key]) ? p[key] : ""}
        onChange={(e) => update(key, e.target.value === "" ? NaN : Number(e.target.value))}
      />
    </label>
  );
  const text = (
    key: "sector" | "nationality" | "employerCategory" | "employer" | "extraNotes",
    label: string,
    options?: string[],
  ) => (
    <label key={key}>
      <span className="field-label">{label}</span>
      {options ? (
        <select className="field" value={p[key]} onChange={(e) => update(key, e.target.value)}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input
          className="field"
          value={p[key]}
          maxLength={100}
          onChange={(e) => update(key, e.target.value)}
        />
      )}
    </label>
  );
  return (
    <>
      <div className="mb-5 flex flex-wrap gap-3">
        <Button
          variant="outline"
          onClick={() => {
            setP(structuredClone(referencePresets.personal));
            setPreferredMonths(referencePresets.personal.months);
            setSaved(false);
          }}
        >
          سيناريو المرجع الشخصي
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setP(structuredClone(referencePresets.realEstate));
            setPreferredMonths(referencePresets.realEstate.months);
            setSaved(false);
          }}
        >
          سيناريو المرجع العقاري
        </Button>
      </div>
      <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
        <div>
          <section className="form-section">
            <h3>١. معلومات العميلة</h3>
            <div className="form-grid">
              {text("sector", "قطاع العمل", [
                "حكومي",
                "شبه حكومي",
                "خاص",
                "عسكري",
                "عمل حر",
                "متقاعد",
              ])}
              {text("nationality", "الجنسية", ["سعودية", "خليجية", "مقيمة"])}
              {text("employerCategory", "فئة جهة العمل", ["الفئة أ", "الفئة ب", "الفئة ج"])}
              {text("employer", "اسم جهة العمل")}
            </div>
            <label className="mt-4 flex gap-2 text-xs">
              <input type="checkbox" checked={selected.category === "estate"} readOnly />
              الحسبة لتمويل عقاري
            </label>
          </section>
          <section className="form-section">
            <div className="section-title">
              <h3>٢. الدخل الشهري</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => update("gross", p.basic + p.housing + p.transport + p.allowances)}
              >
                جمع الراتب تلقائيًا
              </Button>
            </div>
            <div className="form-grid">
              {num("basic", "الراتب الأساسي")}
              {num("housing", "بدل السكن")}
              {num("transport", "بدل النقل")}
              {num("allowances", "بدلات أخرى")}
              {num("gross", "إجمالي الراتب")}
              {num("net", "الراتب بعد استقطاع التأمينات الاجتماعية")}
              {num("extra", "مصادر الدخل الأخرى")}
              {text("extraNotes", "تفاصيل مصادر الدخل الإضافي")}
            </div>
            <label className="mt-4 flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={p.extraVerified}
                onChange={(e) => update("extraVerified", e.target.checked)}
              />
              الدخل الإضافي موثق في السيناريو التجريبي
            </label>
            <p className="mt-3 text-[11px] text-muted-foreground">
              وفق المرجع: الدخل المستخدم = إجمالي الراتب + الدخل الآخر. الراتب بعد التأمينات مدخل
              مستقل للعرض، ولا يغير قاعدة الدخل.
            </p>
          </section>
          <section className="form-section">
            <h3>٣. الالتزامات غير البنكية (شهريًا)</h3>
            <div className="form-grid">
              {num("employerLoan", "تمويل من جهة العمل")}
              {num("familyLoan", "سلفة من الأصدقاء والأقارب")}
              {num("otherLoan", "التزامات غير بنكية أخرى")}
            </div>
          </section>
          <section className="form-section">
            <h3>٤. المصاريف الشهرية</h3>
            <div className="form-grid">
              {expenseFields.map(([key, label]) => (
                <label key={key}>
                  <span className="field-label">{label}</span>
                  <input
                    type="number"
                    min="0"
                    className="field"
                    value={Number.isFinite(p.expenses[key]) ? p.expenses[key] : ""}
                    onChange={(e) =>
                      update("expenses", {
                        ...p.expenses,
                        [key]: e.target.value === "" ? NaN : Number(e.target.value),
                      })
                    }
                  />
                </label>
              ))}
              {num("oneTime", "مصاريف مستقبلية لمرة واحدة (لا تدخل نسبة الاستقطاع)")}
            </div>
          </section>
          <section className="form-section">
            <h3>٥. الالتزامات البنكية</h3>
            <div className="form-grid">
              {num("bank", "أقساط التمويل الحالية")}
              {num("otherBank", "التزامات بنكية موثقة أخرى")}
              {num("requestedInstallment", "القسط الشهري المطلوب")}
            </div>
          </section>
          <section className="form-section">
            <h3>٦. تفاصيل التمويل</h3>
            <label className="mb-4 block">
              <span className="field-label">الغرض من التمويل</span>
              <input
                className="field"
                maxLength={200}
                value={purpose}
                placeholder="مثل شراء سيارة أو منزل"
                onChange={(e) => setPurpose(e.target.value)}
              />
            </label>
            {selected.existing && (
              <label className="mb-4 block">
                <span className="field-label">
                  رقم العقد القائم وتفاصيل الرصيد والقسط والمدة المتبقية
                </span>
                <input
                  className="field"
                  maxLength={500}
                  value={contract}
                  onChange={(e) => setContract(e.target.value)}
                />
              </label>
            )}
            {selected.category === "estate" && (
              <>
                <label className="mb-4 flex gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={land}
                    onChange={(e) => setLand(e.target.checked)}
                  />
                  ملكية الأرض متحققة في السيناريو
                </label>
                <label className="mb-4 block">
                  <span className="field-label">بيانات العقار / المشروع والجدول المتوقع</span>
                  <input
                    className="field"
                    maxLength={500}
                    placeholder="بيانات تجريبية، تخضع للتحقق"
                  />
                </label>
              </>
            )}
            <div className="form-grid">
              {num(
                "amount",
                refinance
                  ? "مبلغ دفعة التملك المطلوب إعادة تمويلها"
                  : auto
                    ? "سعر السيارة"
                    : selected.category === "estate"
                      ? "قيمة العقار / ميزانية البناء"
                      : "المبلغ المطلوب",
              )}
              {num("months", "مدة التمويل بالأشهر")}
              {num("rate", "معدل ربح اسمي افتراضي % (ليس APR)")}
              {num("threshold", "حد الاستقطاع الافتراضي %")}
            </div>
            <p className="mt-4 text-[11px] leading-6 text-muted-foreground">
              الحسبة توضيحية وليست عرضًا من المصرف. معدل الربح الاسمي ليس معدل النسبة السنوية.
              التأمين والرسوم الإدارية غير متضمنة وتحتاج تسعيرًا رسميًا.
            </p>
          </section>
        </div>
        <aside>
          <div className="sticky top-6">
            <div className="panel">
              <div className="flex items-center gap-2">
                <Calculator className="h-5 w-5" />
                <h3 className="font-medium">تقييم القدرة التمويلية</h3>
              </div>
              <span
                className={`mt-5 inline-block text-sm ${result.status === "مؤهل للتمويل" ? "text-success" : "text-warning"}`}
              >
                {result.status}
              </span>
              <div className="py-4 text-center">
                <p className="text-xs text-muted-foreground">القسط الشهري المطلوب (مدخل)</p>
                <strong className="mt-2 block text-3xl">
                  {result.supported ? money(result.monthly) : "غير متاح لهذا المنتج"}{" "}
                  <span className="text-xs">ر.س</span>
                </strong>
              </div>
              <p className="my-3 text-xs leading-7 text-muted-foreground">{result.reason}</p>
              {[
                ["إجمالي الراتب المدخل", result.gross],
                ["إجمالي الدخل (الإجمالي + الدخل الآخر)", result.income],
                ["الراتب بعد التأمينات (للعرض)", result.missing ? null : p.net],
                ["الالتزامات البنكية (الحالية + المطلوبة)", result.totalBankDebt],
                ["الالتزامات غير البنكية", result.nonBank],
                ["المصاريف الشهرية", result.living],
                ["الفائض الشهري", result.surplus],
                ["أقصى قسط إضافي بعد القسط المطلوب", result.capacity],
                ["أقصى مبلغ تمويل تقديري", result.principal],
              ].map(([name, value]) => (
                <div
                  key={String(name)}
                  className="flex justify-between gap-3 border-b border-border py-3 text-[11px]"
                >
                  <span className="text-muted-foreground">{name}</span>
                  <strong>{money(typeof value === "number" ? value : null)}</strong>
                </div>
              ))}
              <div className="my-3 bg-cream p-4 text-xs leading-7">
                <p>
                  إجمالي المدفوعات وتكلفة المنتج{auto ? " ودفعة التملك" : ""}: غير متاح من المرجع.
                </p>
                <p>المبلغ المطلوب مدخل للطلب، وليس مبلغ القدرة التقديري.</p>
              </div>
              <details className="my-4 text-xs leading-7">
                <summary className="cursor-pointer">تفصيل الحساب حسب المرجع</summary>
                <p>
                  الدخل = {money(result.gross)} + {money(result.missing ? null : p.extra)} ={" "}
                  {money(result.income)}
                </p>
                <p>
                  الالتزامات للنسبة = الحالية + المطلوبة + غير البنكية ={" "}
                  {money(
                    result.existing === null || result.monthly === null
                      ? null
                      : result.existing + result.monthly,
                  )}
                </p>
                <p>نسبة الاستقطاع = الالتزامات ÷ الدخل × 100.</p>
                <p>الفائض = الدخل − المصاريف − الالتزامات.</p>
                <p>
                  القسط الإضافي = الأكبر بين صفر و(الدخل × الحد ÷ 100 − الالتزامات، بما فيها القسط
                  المطلوب).
                </p>
                <p>
                  مبلغ القدرة = القسط الإضافي × [1 − (1 + r)^−n] ÷ r؛ r = المعدل السنوي ÷ 1200، n ={" "}
                  {p.months} شهرًا. عند معدل صفر: القسط × المدة.
                </p>
                <p>
                  الأهلية: تجاوز عند دخل ≤ 0 أو نسبة أعلى من الحد؛ حدي عند فائض سالب أو نسبة أعلى من
                  88% من الحد؛ وإلا مؤهل وفق الحساب التجريبي.
                </p>
              </details>
              <div className="mt-4">
                <div className="flex justify-between text-xs">
                  <span>نسبة الاستقطاع المتوقعة</span>
                  <strong>
                    {result.dbr === null ? "غير متاح" : `${result.dbr.toFixed(1)}%`} / {p.threshold}
                    %
                  </strong>
                </div>
                <progress
                  className="mt-3 h-2 w-full accent-primary"
                  max="100"
                  value={result.dbr ?? 0}
                />
              </div>
              <p className="my-4 text-[10px] leading-6 text-muted-foreground">
                الالتزامات الحالية والقسط المقترح محسوبة مرة واحدة. حد الاستقطاع افتراضي قابل
                للتعديل، وليس حدًا نظاميًا رسميًا.
              </p>
              <Button
                className="w-full"
                disabled={
                  busy ||
                  result.missing ||
                  p.amount <= 0 ||
                  p.months < 1 ||
                  (selected.existing && !contract.trim())
                }
                onClick={async () => {
                  const data = await act({ kind: "profile", profile: p });
                  if (data) {
                    setSaved(true);
                    setRequestId(`FIN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
                    setReview(true);
                  }
                }}
              >
                <FileText />
                مراجعة التقرير وتقديم الطلب
              </Button>
              {result.missing && (
                <p className="mt-3 text-xs text-destructive">
                  أكملي جميع المدخلات، بما فيها القسط المطلوب والمدة والمعدل؛ الحقول الفارغة ليست
                  صفرًا.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
      <section className="py-8" aria-label="سيناريوهات مدة السداد">
        <Heading title="قارني السيناريوهات" subtitle={selected.name} />
        <p className="mb-5 text-xs leading-7 text-muted-foreground">
          نفس المبلغ والدخل والالتزامات والمعدل؛ تختلف مدة السداد فقط. الأقساط مشتقة من نموذج
          الإطفاء في المرجع، وليست عرضًا مصرفيًا.
        </p>
        {!scenarios.length ? (
          <p className="text-sm text-muted-foreground">
            يتطلب بيانات تسعير إضافية — نطاق المدة ونموذج تسعير هذا المنتج غير متاحين في المرجع.
          </p>
        ) : (
          <>
            <p className="mb-4 text-xs text-muted-foreground">
              نطاق المرجع لهذا المنتج: {durationLimits(selected)?.min}–
              {durationLimits(selected)?.max} شهرًا.
            </p>
            <div id="financing-options" className="grid gap-4 md:grid-cols-3">
              {scenarios.map((scenario) => {
                const r = scenario.result;
                const chosen = chosenMonths === scenario.months;
                return (
                  <div
                    className={`panel flex flex-col ${chosen ? "ring-2 ring-primary" : ""}`}
                    key={scenario.months}
                  >
                    <h3 className="mb-2 text-sm font-medium leading-7">{scenario.label}</h3>
                    <p className="text-xs text-muted-foreground">{scenario.months} شهرًا</p>
                    {r.pricingAvailable ? (
                      <>
                        <p className="my-4 text-lg font-medium">
                          القسط الشهري: {money(r.monthly)} ر.س
                        </p>
                        <p className="mb-2 text-xs">إجمالي السداد: {money(r.total)} ر.س</p>
                        <p className="mb-2 text-xs">تكلفة التمويل: {money(r.cost)} ر.س</p>
                        <p className="mb-2 text-xs">نسبة الاستقطاع: {r.dbr?.toFixed(1)}%</p>
                        <p className="mb-4 text-xs">الفائض الشهري: {money(r.surplus)} ر.س</p>
                      </>
                    ) : (
                      <p className="my-4 text-sm">يتطلب بيانات تسعير إضافية</p>
                    )}
                    <Button
                      variant="ghost"
                      aria-expanded={expanded.includes(scenario.months)}
                      onClick={() =>
                        setExpanded((prev) =>
                          prev.includes(scenario.months)
                            ? prev.filter((m) => m !== scenario.months)
                            : [...prev, scenario.months],
                        )
                      }
                    >
                      عرض التفاصيل
                    </Button>
                    {expanded.includes(scenario.months) && (
                      <div className="my-3 border-t border-border pt-3 text-xs leading-7">
                        <p>
                          {selected.name} · المبلغ {money(p.amount)} ر.س · المعدل{" "}
                          {Number.isFinite(p.rate) ? p.rate : "غير متاح"}%
                        </p>
                        <p dir="ltr">PMT = P × r / [1 − (1 + r)^−n]</p>
                        <p>
                          r = المعدل ÷ 1200، n = {scenario.months}. عند معدل صفر: المبلغ ÷ المدة.
                        </p>
                        <p>الإجمالي = القسط × {scenario.months}؛ التكلفة = الإجمالي − المبلغ.</p>
                        <p>النسبة = (الالتزامات الحالية + القسط) ÷ {money(r.income)} × 100.</p>
                        <p>
                          الفائض = الدخل − {money(r.living)} مصاريف − {money(r.existing)} التزامات −
                          القسط.
                        </p>
                        <p>
                          أقصى قسط إضافي وفق المرجع: {money(r.capacity)}؛ مبلغ القدرة:{" "}
                          {money(r.principal)}.
                        </p>
                        <p>لا تشمل التأمين أو الرسوم أو دفعات تملك غير واردة في المرجع.</p>
                      </div>
                    )}
                    <Button
                      variant={chosen ? "default" : "outline"}
                      disabled={busy || !r.pricingAvailable}
                      onClick={() => selectScenario(scenario)}
                    >
                      {chosen ? "الخيار المحدد" : "اختيار هذا الخيار"}
                    </Button>
                    <Button
                      className="mt-3"
                      variant="outline"
                      disabled={
                        busy || !r.pricingAvailable || (selected.existing && !contract.trim())
                      }
                      onClick={() => selectScenario(scenario, true)}
                    >
                      متابعة الطلب
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
      <Dialog open={!!submitted} onOpenChange={() => setSubmitted("")}>
        <DialogContent dir="rtl">
          <DialogTitle>تم إرسال طلب التمويل</DialogTitle>
          <DialogDescription className="leading-8">
            تم إرسال طلب التمويل بنجاح ومشاركة تفاصيله مع الموظف المختص لمراجعته. يمكنك متابعة حالة
            طلبك من قسم طلباتي.
          </DialogDescription>
          <p dir="ltr" className="text-center font-medium">
            {submitted}
          </p>
          <span className="status">بانتظار مراجعة الموظف</span>
          <p className="text-xs text-muted-foreground">طلب تجريبي فقط، وليس موافقة ائتمانية.</p>
          <Button asChild>
            <Link to="/requests" onClick={() => setSubmitted("")}>
              متابعة الطلب
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={review} onOpenChange={setReview}>
        <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto">
          <DialogTitle>تقرير التقييم المالي الأولي</DialogTitle>
          <DialogDescription>
            تقرير حسابي تجريبي، وليس موافقة أو تحليلًا ائتمانيًا رسميًا.
          </DialogDescription>
          <h3 className="font-medium">{selected.name}</h3>
          <p className="text-sm">
            {state.name} · {purpose || selected.name}
          </p>
          <p className="text-sm">
            جهة العمل: {p.employer} · {p.sector}
          </p>
          <p className="text-sm">
            المبلغ: {money(p.amount)} ر.س · {p.months} شهرًا
          </p>
          <p className="text-sm">
            القسط: {result.supported ? money(result.monthly) : "غير متاح لهذا المنتج"} · الاستقطاع:{" "}
            {result.dbr === null ? "غير متاح" : `${result.dbr.toFixed(1)}%`}
          </p>
          <p className="text-sm">
            الفائض: {money(result.surplus)} ر.س · {result.status}
          </p>
          <p className="text-xs leading-7 text-muted-foreground">
            نحتاج التحقق من الراتب والتأمينات والالتزامات والمستندات. الدخل الآخر المدخل محتسب كما
            في المرجع. {selected.existing ? `العقد القائم: ${contract}` : ""} القرار لدى الموظف ولا
            ينفذه المساعد.
          </p>
          <Button
            disabled={busy || !saved}
            onClick={async () => {
              const data = await act({
                kind: "submit",
                id: requestId,
                destination: selected.id,
                text: purpose || selected.name,
              });
              if (data?.applications.some((a) => a.id === requestId)) {
                setSubmitted(requestId);
                setReview(false);
              }
            }}
          >
            إرسال الطلب للمراجعة
          </Button>
          <Button variant="outline" onClick={() => setReview(false)}>
            العودة للتعديل
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
