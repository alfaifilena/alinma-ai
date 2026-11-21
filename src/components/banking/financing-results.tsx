import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Calculator, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useBank } from "./provider";
import { Heading } from "./shell";
import { FinancingProgress, useFinancingFlow } from "./financing-flow";
import { financingErrors } from "@/lib/banking/financing-flow";
import { compareProducts, assessProduct, durationLimits } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
import { money } from "@/lib/banking/engine";
import { BackArrow } from "./back-navigation";
export function FinancingResults() {
  const { state, act, busy } = useBank();
  const { draft, setDraft, ready } = useFinancingFlow();
  const [review, setReview] = useState(false);
  const [expanded, setExpanded] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState("");
  const [requestId, setRequestId] = useState("");
  const selected = products.find((item) => item.id === draft.productId);
  if (!ready) return <Heading title="نتائج التمويل ومقارنة السيناريوهات" />;
  if (!selected || !draft.calculated || Object.keys(financingErrors(draft, selected)).length) {
    return (
      <>
        <Heading title="نتائج التمويل ومقارنة السيناريوهات" />
        <FinancingProgress step={2} />
        <Button asChild>
          <Link to="/assessment">بيانات التمويل</Link>
        </Button>
      </>
    );
  }
  const scenarios = compareProducts(draft.profile, selected, draft.profile.months);
  const chosenMonths = draft.chosenMonths;
  const chosen = scenarios.find((item) => item.months === chosenMonths);
  const p = chosen?.profile ?? draft.profile;
  const result = assessProduct(p, selected);
  const auto = selected.category === "auto";
  const { purpose, contract } = draft;
  async function selectScenario(scenario: (typeof scenarios)[number]) {
    if (!scenario.result.available || !scenario.result.pricingAvailable) return;
    const data = await act({
      kind: "selection",
      destination: scenario.product.id,
      profile: scenario.profile,
    });
    if (data) setDraft((previous) => ({ ...previous, chosenMonths: scenario.months }));
  }
  return (
    <>
      <Heading title="نتائج التمويل ومقارنة السيناريوهات" />
      <FinancingProgress step={2} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div className="text-sm leading-8">
          <h3 className="font-semibold">{selected.name}</h3>
          <p>
            المبلغ المطلوب: {money(draft.profile.amount)} ر.س · المدة المفضلة:{" "}
            {draft.profile.months} شهرًا
          </p>
          <p>
            {state.name} · {purpose || selected.name}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/assessment">تعديل البيانات</Link>
        </Button>
      </div>
      <section aria-label="التقييم المالي">
        <div className="max-w-3xl">
          <div className="border-y border-border py-5">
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
                88% من الحد؛ وإلا مؤهل وفق التقييم الحسابي الأولي.
              </p>
            </details>
            <div className="mt-4">
              <div className="flex justify-between text-xs">
                <span>نسبة الاستقطاع المتوقعة</span>
                <strong>
                  {result.dbr === null ? "غير متاح" : `${result.dbr.toFixed(1)}%`} / {p.threshold}%
                </strong>
              </div>
              <progress
                className="mt-3 h-2 w-full accent-primary"
                max="100"
                value={result.dbr ?? 0}
              />
            </div>
            <p className="my-4 text-[10px] leading-6 text-muted-foreground">
              الالتزامات الحالية والقسط المقترح محسوبة مرة واحدة. حد الاستقطاع افتراضي قابل للتعديل،
              وليس حدًا نظاميًا رسميًا.
            </p>
          </div>
        </div>
      </section>
      <section className="py-8" aria-label="سيناريوهات مدة السداد">
        <Heading title="قارني السيناريوهات" subtitle={selected.name} />
        {state.demoRole !== "customer" && (
          <div className="mb-5 border-b border-border pb-4">
            <p className="mb-3 text-sm">يمكنك عرض الحسابات. لاختيار سيناريو وإرسال طلب، انتقلي إلى حساب العميلة.</p>
            <Button disabled={busy} onClick={() => act({ kind: "role", role: "customer" })}>الانتقال إلى حساب العميلة</Button>
          </div>
        )}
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
                      disabled={busy || state.demoRole !== "customer" || !r.pricingAvailable}
                      onClick={() => selectScenario(scenario)}
                    >
                      {chosen ? "الخيار المحدد" : "اختيار هذا الخيار"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
      <Button
        className="mb-8 w-full"
        disabled={busy || state.demoRole !== "customer" || (scenarios.length > 0 && chosenMonths === null)}
        onClick={async () => {
          const scenario = scenarios.find((item) => item.months === chosenMonths);
          if (scenarios.length > 0 && !scenario) return;
          const data = await act({
            kind: "selection",
            destination: selected.id,
            profile: scenario?.profile ?? draft.profile,
          });
          if (data) {
            setRequestId(`FIN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
            setReview(true);
          }
        }}
      >
        <FileText />
        متابعة تقديم الطلب
      </Button>
      <Dialog open={!!submitted} onOpenChange={() => setSubmitted("")}>
        <DialogContent dir="rtl">
          <div className="flex justify-end"><BackArrow onBack={() => setSubmitted("")} /></div>
          <DialogTitle>تم إرسال طلب التمويل</DialogTitle>
          <DialogDescription className="leading-8">
            تم إرسال طلب التمويل بنجاح ومشاركة تفاصيله مع الموظف المختص لمراجعته. يمكنك متابعة حالة
            طلبك من قسم طلباتي.
          </DialogDescription>
          <p dir="ltr" className="text-center font-medium">
            {submitted}
          </p>
          <span className="status">بانتظار مراجعة الموظف</span>
          <p className="text-xs text-muted-foreground">إرسال الطلب لا يمثل موافقة ائتمانية.</p>
          <Button asChild>
            <Link to="/requests" onClick={() => setSubmitted("")}>
              متابعة الطلب
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={review} onOpenChange={setReview}>
        <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto">
          <div className="flex justify-end"><BackArrow onBack={() => setReview(false)} /></div>
          <FinancingProgress step={3} />
          <DialogTitle>تقرير التقييم المالي الأولي</DialogTitle>
          <DialogDescription>
            تقييم أولي، وليس موافقة أو تحليلًا ائتمانيًا رسميًا.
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
            disabled={busy || (scenarios.length > 0 && chosenMonths === null)}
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
            العودة للنتائج
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
