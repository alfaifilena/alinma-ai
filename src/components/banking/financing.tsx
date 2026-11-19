import { useState, useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Landmark,
  Car,
  Home,
  ChevronLeft,
  ArrowUpLeft,
  Calculator,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBank } from "./provider";
import { Heading } from "./shell";
import { assessProduct } from "@/lib/banking/scenarios";
import { categories, products, type Product } from "@/lib/banking/catalog";
import { expenseFields, type FinancialProfile } from "@/lib/banking/engine";
import { referencePresets } from "@/lib/banking/reference-presets";
import { financingErrors, editFinancingDraft } from "@/lib/banking/financing-flow";
import { FinancingProgress, useFinancingFlow } from "./financing-flow";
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
  const { act, busy } = useBank();
  const { draft, setDraft, ready } = useFinancingFlow();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (ready && product && draft.productId !== product.id) {
      setDraft((previous) => editFinancingDraft(previous, { productId: product.id }));
    }
  }, [ready, product?.id]);
  const { profile: p, productId: choice, purpose, contract, land } = draft;
  const selected = products.find((item) => item.id === choice);
  if (!selected) return <Heading title="المنتج غير موجود" />;
  const auto = selected.category === "auto";
  const refinance = selected.id === "auto-4";
  const change = (next: Partial<typeof draft>) =>
    setDraft((previous) => editFinancingDraft(previous, next));
  const update = (key: keyof FinancialProfile, value: unknown) => {
    setDraft((previous) =>
      editFinancingDraft(previous, { profile: { ...previous.profile, [key]: value } }),
    );
  };
  async function calculate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const validation = financingErrors(draft, selected);
    setErrors(validation);
    if (Object.keys(validation).length) return;
    const data = await act({ kind: "selection", destination: selected.id, profile: p });
    if (!data) return;
    assessProduct(p, selected);
    setDraft((previous) => ({ ...previous, calculated: true, chosenMonths: null }));
    await navigate({ to: "/financing/results" });
  }
  const num = (key: keyof FinancialProfile, label: string) => (
    <label key={key}>
      <span className="field-label">{label}</span>
      <input
        className="field"
        type="number"
        min="0"
        step="any"
        aria-label={label}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `error-${key}` : undefined}
        value={typeof p[key] === "number" && Number.isFinite(p[key]) ? p[key] : ""}
        onChange={(e) => update(key, e.target.value === "" ? NaN : Number(e.target.value))}
      />
      {errors[key] && (
        <span id={`error-${key}`} className="mt-1 block text-xs text-destructive">
          {errors[key]}
        </span>
      )}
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
      <FinancingProgress step={1} />
      <form noValidate onSubmit={calculate}>
        <label className="mb-5 block">
          <span className="field-label">منتج التمويل</span>
          <select
            className="field"
            value={choice}
            onChange={(e) => change({ productId: e.target.value })}
          >
            {products.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="mb-5 flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              change({ profile: structuredClone(referencePresets.personal) });
            }}
          >
            سيناريو المرجع الشخصي
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              change({ profile: structuredClone(referencePresets.realEstate) });
            }}
          >
            سيناريو المرجع العقاري
          </Button>
        </div>
        <div className="grid gap-8">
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
                  type="button"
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
                      aria-label={label}
                      min="0"
                      className="field"
                      aria-invalid={!!errors[`expenses.${key}`]}
                      value={Number.isFinite(p.expenses[key]) ? p.expenses[key] : ""}
                      onChange={(e) =>
                        update("expenses", {
                          ...p.expenses,
                          [key]: e.target.value === "" ? NaN : Number(e.target.value),
                        })
                      }
                    />
                    {errors[`expenses.${key}`] && (
                      <span className="mt-1 block text-xs text-destructive">
                        {errors[`expenses.${key}`]}
                      </span>
                    )}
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
                  onChange={(e) => change({ purpose: e.target.value })}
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
                    onChange={(e) => change({ contract: e.target.value })}
                  />
                </label>
              )}
              {selected.category === "estate" && (
                <>
                  <label className="mb-4 flex gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={land}
                      onChange={(e) => change({ land: e.target.checked })}
                    />
                    ملكية الأرض متحققة في السيناريو
                  </label>
                  <label className="mb-4 block">
                    <span className="field-label">بيانات العقار / المشروع والجدول المتوقع</span>
                    <input
                      className="field"
                      maxLength={500}
                      placeholder="بيانات تجريبية، تخضع للتحقق"
                      value={draft.property}
                      onChange={(e) => change({ property: e.target.value })}
                    />
                    {errors[`expenses.${key}`] && (
                      <span className="mt-1 block text-xs text-destructive">
                        {errors[`expenses.${key}`]}
                      </span>
                    )}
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
        </div>
        {Object.keys(errors).length > 0 && (
          <div role="alert" className="mb-4 text-sm leading-7 text-destructive">
            أكملي الحقول غير الصحيحة قبل حساب خيارات التمويل.
            {errors.contract && <p>{errors.contract}</p>}
          </div>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={busy || !ready}>
          <Calculator />
          احسب خيارات التمويل
        </Button>
      </form>
    </>
  );
}
