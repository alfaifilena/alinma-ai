import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Heading } from "./shell";
import { useBank } from "./provider";
import { money } from "@/lib/banking/engine";
import { assessProduct } from "@/lib/banking/scenarios";
import { products } from "@/lib/banking/catalog";
import { ShieldCheck, ClipboardList } from "lucide-react";
export function Employee() {
  const { state, act, busy } = useBank();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState("");
  const app = state.applications.find((a) => a.id === selected);
  const product = products.find((p) => p.id === app?.product);
  const report = app
    ? assessProduct({ ...app.profile, amount: app.amount, months: app.months }, product)
    : null;
  return (
    <>
      <Heading title="لوحة الموظف" subtitle="مراجعة بشرية، وقرارات تجريبية واضحة وقابلة للتتبع." />
      {state.demoRole !== "employee" ? (
        <div className="py-16 text-center">
          <ShieldCheck className="mx-auto mb-5 h-12 w-12 text-primary" />
          <h3 className="text-xl">بوابة مراجعة التمويل</h3>
          <p className="my-4 text-sm text-muted-foreground">
            هذه بوابة موظف تجريبية للمحكّمين فقط، وليست صلاحية موظف مصرف حقيقي.
          </p>
          <Button onClick={() => act({ kind: "role", role: "employee" })}>دخول كموظف تجريبي</Button>
        </div>
      ) : (
        <>
          <div className="metric-grid mb-7">
            {[
              ["إجمالي الطلبات", state.applications.length],
              [
                "بانتظار المراجعة",
                state.applications.filter((a) => a.status === "بانتظار مراجعة الموظف").length,
              ],
              [
                "معلومات إضافية",
                state.applications.filter((a) => a.status === "طلب معلومات إضافية").length,
              ],
              [
                "اعتماد تجريبي",
                state.applications.filter((a) => a.status === "اعتماد تجريبي").length,
              ],
              ["رفض تجريبي", state.applications.filter((a) => a.status === "رفض تجريبي").length],
            ].map(([label, count]) => (
              <div className="metric" key={label}>
                <p>{label}</p>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          <input
            className="field mb-5 max-w-sm"
            placeholder="بحث باسم العميلة أو رقم الطلب"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="table-wrap">
            <table className="bank-table">
              <thead>
                <tr>
                  {[
                    "رقم الطلب",
                    "العميلة",
                    "المنتج",
                    "المبلغ",
                    "التاريخ",
                    "التقييم الأولي",
                    "الحالة",
                    "",
                  ].map((s, i) => (
                    <th key={i}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.applications
                  .filter((a) => (a.customer + a.id).includes(query))
                  .map((a) => (
                    <tr key={a.id}>
                      <td dir="ltr">{a.id}</td>
                      <td>{a.customer}</td>
                      <td>{products.find((p) => p.id === a.product)?.name}</td>
                      <td>{money(a.amount)}</td>
                      <td>{a.date.slice(0, 10)}</td>
                      <td>
                        {
                          assessProduct(
                            a.profile,
                            products.find((p) => p.id === a.product),
                          ).status
                        }
                      </td>
                      <td>{a.status}</td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelected(a.id);
                            setReason("");
                          }}
                        >
                          مراجعة
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {!state.applications.length && (
            <p className="py-14 text-center text-sm text-muted-foreground">
              لا توجد طلبات. قدّمي طلبًا من حساب العميلة لبدء المراجعة.
            </p>
          )}
          {app && report && (
            <section className="mt-8 border-t border-border pt-7">
              <Heading title={`مراجعة ${app.id}`} subtitle={`${app.customer} · ${product?.name}`} />
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="mb-4 font-medium">ملف العميلة المالي</h3>
                  {[
                    ["الراتب الأساسي", app.profile.basic],
                    ["بدل السكن", app.profile.housing],
                    ["بدل النقل", app.profile.transport],
                    ["البدلات الأخرى", app.profile.allowances],
                    ["الإجمالي", app.profile.gross],
                    ["بعد التأمينات", app.profile.net],
                    ["دخل إضافي", app.profile.extra],
                    ["الالتزامات الحالية", report.existing],
                    ["المصاريف", report.living],
                    ["القسط المقترح", report.monthly],
                    ["الفائض", report.surplus],
                    ["أقصى قسط إضافي", report.capacity],
                    ["أقصى مبلغ تقديري", report.principal],
                  ].map(([name, value]) => (
                    <div
                      className="flex justify-between border-b border-border py-3 text-xs"
                      key={String(name)}
                    >
                      <span>{name}</span>
                      <strong>{money(typeof value === "number" ? value : null)} ر.س</strong>
                    </div>
                  ))}
                  <p className="my-4 text-xs">
                    جهة العمل: {app.profile.employer} · {app.profile.sector}
                  </p>
                  <p className="text-xs">
                    الدخل الإضافي:{" "}
                    {app.profile.extraVerified ? "موثق تجريبيًا" : "غير موثق، محتسب كما في المرجع"}
                  </p>
                </div>
                <div>
                  <h3 className="mb-4 font-medium">النتائج والمخاطر</h3>
                  <p className="mb-3 text-xs leading-7">
                    {report.reason} إجمالي المدفوعات والتكلفة ودفعة التملك غير متاحة من المرجع.
                  </p>
                  <p className="mb-3 text-sm">
                    {report.status} · نسبة الاستقطاع {report.dbr?.toFixed(1) ?? "غير متاح"}%
                  </p>
                  <p className="text-xs leading-7 text-muted-foreground">
                    هذا تقرير حسابي، لا يمثل تقييمًا ائتمانيًا رسميًا. راجعي إثبات الراتب، جهة
                    العمل، تقرير الالتزامات والعقد، وتحقق الدخل الإضافي.{" "}
                    {report.surplus !== null && report.surplus < 0
                      ? "الفائض محدود ويحتاج مراجعة دقيقة."
                      : ""}
                  </p>
                  <h4 className="my-4 text-sm font-medium">سبب القرار / المعلومات المطلوبة</h4>
                  <textarea
                    className="field min-h-24 py-3"
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="mt-5 flex flex-wrap gap-2">
                    {["اعتماد تجريبي", "رفض تجريبي", "طلب معلومات إضافية", "إعادة للتعديل"].map(
                      (status) => (
                        <Button
                          key={status}
                          size="sm"
                          variant={status === "اعتماد تجريبي" ? "default" : "outline"}
                          disabled={
                            busy ||
                            (status !== "اعتماد تجريبي" && !reason.trim()) ||
                            ["اعتماد تجريبي", "رفض تجريبي"].includes(app.status)
                          }
                          onClick={() =>
                            act({ kind: "decision", id: app.id, destination: status, text: reason })
                          }
                        >
                          {status}
                        </Button>
                      ),
                    )}
                  </div>
                  <h4 className="my-5 text-sm font-medium">سجل القرارات</h4>
                  {app.audit.map((line, i) => (
                    <p className="my-2 break-words text-[11px] text-muted-foreground" key={i}>
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
