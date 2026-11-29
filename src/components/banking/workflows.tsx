import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Search,
  ShieldCheck,
  Wallet,
  ReceiptText,
  CalendarClock,
  CheckCircle,
  UserRound,
  Leaf,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Heading } from "./shell";
import { useBank } from "./provider";
import { BankCard, Transactions } from "./dashboard";
import { accountBeneficiaries } from "@/lib/banking/state";
import { money, normalizeArabic, savingsOpportunity, shortfalls } from "@/lib/banking/engine";
import { bankingErrors } from "@/lib/banking/errors";
function InternalTransfer() {
  const { state, act, busy } = useBank();
  const [source, setSource] = useState<"current" | "savings">("savings");
  const [amount, setAmount] = useState("");
  const destination = source === "savings" ? "current" : "savings";
  const balance = source === "savings" ? state.savings : state.balance;
  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0 && value <= balance;
  return (
    <section className="form-section">
      <h3>تحويل بين حساباتي</h3>
      <div className="form-grid">
        <label>
          <span className="field-label">من الحساب</span>
          <select
            className="field"
            value={source}
            onChange={(e) => setSource(e.target.value === "savings" ? "savings" : "current")}
          >
            <option value="current">الحساب الجاري</option>
            <option value="savings">حساب الادخار</option>
          </select>
        </label>
        <label>
          <span className="field-label">إلى الحساب</span>
          <select
            className="field"
            value={destination}
            onChange={(e) => setSource(e.target.value === "current" ? "savings" : "current")}
          >
            <option value="current">الحساب الجاري</option>
            <option value="savings">حساب الادخار</option>
          </select>
        </label>
        <label>
          <span className="field-label">مبلغ التحويل الداخلي</span>
          <input
            className="field"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
      </div>
      <div className="my-4 flex flex-wrap gap-6 text-sm">
        <p>
          الحساب الجاري: <strong>{money(state.balance)} ر.س</strong>
        </p>
        <p>
          حساب الادخار: <strong>{money(state.savings)} ر.س</strong>
        </p>
      </div>
      {value > balance && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {bankingErrors.insufficientBalance}
        </p>
      )}
      <Button
        disabled={busy || !valid}
        onClick={async () => {
          const result = await act({
            kind: "prepare",
            operation: "internal",
            source,
            destination,
            amount: value,
          });
          if (result) setAmount("");
        }}
      >
        <ArrowLeftRight />
        مراجعة التحويل الداخلي
      </Button>
    </section>
  );
}
export function Transfers() {
  const { state, act, busy } = useBank();
  const [query, setQuery] = useState("");
  const [amount, setAmount] = useState("500");
  const [selected, setSelected] = useState("");
  const matches = accountBeneficiaries(state).filter(
    (b) =>
      b.id !== `demo-${state.customer}` &&
      normalizeArabic(b.name + " " + b.nickname).includes(normalizeArabic(query)),
  );
  return (
    <>
      <Heading title="التحويلات" subtitle="اختاري المستفيد وراجعي بيانات التحويل قبل التأكيد." />
      <InternalTransfer />
      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <label className="field-label">المبلغ بالريال السعودي</label>
          <input
            type="number"
            className="field mb-6"
            min="0.01"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setSelected("");
            }}
          />
          <label className="field-label">المستفيدون المحفوظون</label>
          {Number(amount) > state.balance && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {bankingErrors.insufficientBalance}
            </p>
          )}
          {amount !== "" && (!Number.isFinite(Number(amount)) || Number(amount) <= 0) && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {bankingErrors.invalidAmount}
            </p>
          )}
          <input
            className="field mb-4"
            placeholder="ابحثي بالاسم أو الاسم المختصر"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected("");
            }}
          />
          {matches.map((b) => (
            <div key={b.id} className="transaction">
              <div className="transaction-icon">
                <UserRound className="h-4 w-4" />
              </div>
              <div className="flex-1">
                <p>{b.name}</p>
                <small>
                  {b.bank} · ****{b.last} {b.nickname && `· ${b.nickname}`}
                </small>
              </div>
              <Button
                variant={selected === b.id ? "default" : "outline"}
                size="sm"
                onClick={() => setSelected(b.id)}
              >
                {selected === b.id ? "تم الاختيار" : "اختيار"}
              </Button>
            </div>
          ))}
          {!matches.length && <p className="py-8 text-muted-foreground">لا يوجد مستفيد مطابق.</p>}
          <Button
            className="mt-6 w-full"
            disabled={!selected || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || busy}
            onClick={() =>
              act({
                kind: "prepare",
                operation: "transfer",
                amount: Number(amount),
                destination: selected,
              })
            }
          >
            مراجعة التحويل
            <ArrowLeftRight />
          </Button>
        </div>
        <div className="border-r border-border pr-7">
          <h3 className="mb-3 text-lg font-medium">حسابك الجاري</h3>
          <p className="text-sm text-muted-foreground">•••• 4000</p>
          <strong className="my-5 block text-3xl">
            {money(state.balance)} <span className="text-sm">ر.س</span>
          </strong>
          <div className="flex gap-3 text-xs leading-7 text-muted-foreground">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            لن يُنفذ أي تحويل دون تأكيدك. الأسماء المتكررة تظهر منفصلة بحسب الحساب والبنك.
          </div>
        </div>
      </div>
    </>
  );
}
export function Payments() {
  const { state, act, busy } = useBank();
  return (
    <>
      <Heading title="المدفوعات" subtitle="فواتيرك ومستحقاتك، بكل وضوح." />
      <div className="space-y-4">
        {state.bills.map((b) => (
          <div className="panel flex items-center gap-4" key={b.id}>
            <div className="transaction-icon">
              <ReceiptText className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium">{b.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground">تاريخ الاستحقاق: {b.due}</p>
            </div>
            <div className="text-left">
              <strong>{money(b.amount)} ر.س</strong>
              <div className="mt-3">
                {b.paid ? (
                  <span className="status">مدفوعة</span>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => act({ kind: "prepare", operation: "bill", destination: b.id })}
                  >
                    دفع الفاتورة
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
export function Cards() {
  const { state, act, busy } = useBank();
  return (
    <>
      <Heading title="بطاقاتي" subtitle="تحكمي ببطاقتك، وكوني مطمئنة." />
      <div className="max-w-xl">
        <BankCard />
        <div className="mt-8 space-y-4">
          <div className="flex justify-between">
            <span>بطاقة الإنماء مدى الكلاسيكية</span>
            <span className="status">{state.cardFrozen ? "موقوفة مؤقتًا" : "نشطة"}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">رقم البطاقة</span>
            <span>•••• 3835</span>
          </div>
          <Button
            className="w-full"
            variant={state.cardFrozen ? "default" : "outline"}
            disabled={busy}
            onClick={() => act({ kind: "card" })}
          >
            {state.cardFrozen ? "إعادة تفعيل البطاقة" : "إيقاف البطاقة مؤقتًا"}
          </Button>
          <p className="text-xs text-muted-foreground">
            يمكنك إيقاف البطاقة مؤقتًا وإعادة تفعيلها بعد التأكيد.
          </p>
        </div>
      </div>
    </>
  );
}
export function Savings() {
  const { state, act, busy } = useBank();
  const [analyzed, setAnalyzed] = useState(false);
  const [amount, setAmount] = useState("");
  const upcoming = state.bills.filter((b) => !b.paid).reduce((s, b) => s + b.amount, 0);
  const opportunity = savingsOpportunity(state);
  const safe = opportunity.suggested;
  const savingsHistory = state.transactions.filter((transaction) =>
    ["save", "protect", "internal"].includes(transaction.type),
  );
  function discoverSavings() {
    setAnalyzed(true);
    setAmount(safe === null ? "" : String(safe));
  }
  return (
    <>
      <Heading title="الادخار الذكي" subtitle="ادخري بمرونة، مع الحفاظ على راحة بالك." />
      <section className="mb-6 border-b border-border pb-6">
        <div className="section-title">
          <h3 className="flex items-center gap-2">
            <Leaf className="h-4 w-4 text-success" />
            ادخارك ينمو معك
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">هدفك · صندوق الطوارئ</p>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
          <strong className="text-2xl" dir="ltr">
            {money(state.savings)} <span className="text-xs font-normal">ر.س</span>
          </strong>
          <span className="text-xs text-muted-foreground">من 20,000 ر.س</span>
        </div>
        <progress
          className="savings-progress"
          aria-label="التقدم نحو صندوق الطوارئ"
          max={20000}
          value={Math.min(20000, Math.max(0, state.savings))}
        />
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <p>كل خطوة صغيرة تصنع فرقًا كبيرًا.</p>
          <span>{Math.round(Math.min(100, Math.max(0, state.savings / 200)))}٪ من الهدف</span>
        </div>
        <Button variant="outline" className="mt-4" size="sm" onClick={discoverSavings}>
          <Plus />
          اكتشف فرصة الادخار
        </Button>
      </section>
      <div className="metric-grid">
        <div className="metric">
          <p>رصيد الادخار</p>
          <strong>{money(state.savings)} ر.س</strong>
        </div>
        <div className="metric">
          <p>المستحقات القادمة</p>
          <strong>{money(upcoming)} ر.س</strong>
        </div>
        <div className="metric">
          <p>مبلغ الأمان</p>
          <strong>{money(state.buffer)} ر.س</strong>
        </div>
      </div>
      <InternalTransfer />
      <section className="form-section">
        <label className="field-label">مبلغ الأمان الذي تريدين الاحتفاظ به</label>
        <input
          className="field max-w-sm"
          type="number"
          min="0"
          value={state.buffer}
          onChange={(e) => {
            act({ kind: "buffer", amount: Number(e.target.value) });
            setAnalyzed(false);
          }}
        />
        <p className="mt-4 text-xs text-muted-foreground">
          {opportunity.spending === null
            ? bankingErrors.savingsMissing
            : `المصاريف والالتزامات المسجلة: ${money(opportunity.spending)} ر.س، إضافة إلى الفواتير غير المدفوعة ومبلغ الأمان.`}{" "}
          {opportunity.limitation}
        </p>
        <Button className="mt-5" onClick={discoverSavings}>
          <Wallet />
          تحليل الادخار الآن
        </Button>
      </section>
      {analyzed && (
        <section className="py-7">
          <span className="status">تحليل القدرة على الادخار</span>
          <h3 className="mt-4 text-xl">
            {safe === null
              ? "معلومات الادخار غير مكتملة"
              : safe > 0
                ? "تتوفر فرصة متوقعة للادخار"
                : "الأولوية الآن لتغطية مستحقاتك"}
          </h3>
          <p className="my-4 text-sm text-muted-foreground">
            الفائض المتوقع: {money(safe)} ر.س بعد حجز المصاريف والمستحقات ومبلغ الأمان.
          </p>
          <label className="field-label">مبلغ الادخار</label>
          <input
            className="field max-w-sm"
            type="number"
            min="0"
            max={safe ?? 0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <p className="my-3 text-xs">
            الرصيد بعد الادخار: {money(state.balance - Number(amount))} ر.س
          </p>
          <div className="flex gap-3">
            <Button
              disabled={busy || safe === null || Number(amount) <= 0 || Number(amount) > safe}
              onClick={() => act({ kind: "prepare", operation: "save", amount: Number(amount) })}
            >
              ادخري الآن
            </Button>
            <Button variant="ghost" onClick={() => setAnalyzed(false)}>
              ليس الآن
            </Button>
          </div>
        </section>
      )}
      <section className="py-7">
        <h3 className="mb-4 text-lg font-semibold">سجل عمليات الادخار</h3>
        {savingsHistory.length === 0 ? (
          <p className="text-muted-foreground">لا توجد عمليات ادخار حتى الآن.</p>
        ) : (
          savingsHistory.map((transaction) => (
            <div className="transaction" key={transaction.id}>
              <div className="transaction-icon">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
              <div>
                <p>{transaction.name}</p>
                <small>
                  {new Date(transaction.date).toLocaleDateString("ar-SA", {
                    day: "numeric",
                    month: "long",
                    calendar: "gregory",
                    timeZone: "Asia/Riyadh",
                  })}
                  {" · "}
                  {transaction.amount < 0 ? "إيداع في الادخار" : "سحب من الادخار"}
                </small>
              </div>
              <strong
                dir="ltr"
                className={`transaction-amount ${transaction.amount < 0 ? "text-success" : ""}`}
              >
                {transaction.amount < 0 ? "+" : "−"} {money(Math.abs(transaction.amount))} ر.س
              </strong>
            </div>
          ))
        )}
      </section>
    </>
  );
}
export function Upcoming() {
  const { state, act, busy } = useBank();
  const risks = shortfalls(state.balance, state.bills, state.buffer);
  return (
    <>
      <Heading title="المستحقات القادمة" subtitle="نظرة استباقية تحميك من نقص الرصيد." />
      <div className="mb-6 flex items-center gap-3 rounded-lg bg-muted p-4 text-sm">
        <ShieldCheck className="h-5 w-5" />
        توقع حسابي حسب الفواتير المسجلة وترتيب الاستحقاقات، مع حجز مبلغ الأمان المسجل:{" "}
        {money(state.buffer)} ر.س.
      </div>
      {risks.map((b) => (
        <div key={b.id} className="panel mb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-medium">{b.name}</h3>
              <p className="mt-2 text-xs text-muted-foreground">
                {b.due} · {money(b.amount)} ر.س
              </p>
            </div>
            <span className={b.shortfall ? "text-destructive text-xs" : "status"}>
              {b.shortfall ? `عجز متوقع ${money(b.shortfall)} ر.س` : "الرصيد كافٍ"}
            </span>
          </div>
          {b.shortfall > 0 && (
            <div className="mt-5">
              <p className="mb-3 text-sm">
                {state.savings >= b.shortfall
                  ? "يمكن تغطية العجز من الادخار بعد موافقتك."
                  : "رصيد الادخار غير كافٍ لتغطية العجز كاملًا."}
              </p>
              <Button
                disabled={busy || state.savings < b.shortfall}
                onClick={() => act({ kind: "prepare", operation: "protect", amount: b.shortfall })}
              >
                مراجعة تحويل من الادخار
              </Button>
            </div>
          )}
        </div>
      ))}
      {!risks.length && <p>لا توجد مستحقات غير مدفوعة.</p>}
    </>
  );
}
export function Requests() {
  const { state } = useBank();
  return (
    <>
      <Heading title="طلباتي" subtitle="تابعي رحلة طلب التمويل، خطوة بخطوة." />
      {!state.applications.length ? (
        <div className="py-20 text-center">
          <CalendarClock className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
          <h3 className="text-lg">لا توجد طلبات تمويل حتى الآن</h3>
          <Button asChild className="mt-5">
            <Link to="/financing">اكتشفي خيارات التمويل</Link>
          </Button>
        </div>
      ) : (
        state.applications
          .filter((a) =>
            a.customerId ? a.customerId === state.customer : a.customer === state.name,
          )
          .map((a) => (
            <div key={a.id} className="panel mb-4">
              <div className="flex justify-between gap-4">
                <h3 className="font-medium">{a.purpose}</h3>
                <span className="status">{a.status}</span>
              </div>
              <p className="my-3 text-sm">
                {money(a.amount)} ر.س · {a.months} شهرًا
              </p>
              <p className="text-xs text-muted-foreground">
                {a.id} · {a.reason || "القرار النهائي لدى الموظف المختص."}
              </p>
              <div className="mt-4 text-[11px] text-muted-foreground">
                {a.audit.map((x, i) => (
                  <p key={i} className="my-1">
                    {x}
                  </p>
                ))}
              </div>
            </div>
          ))
      )}
    </>
  );
}
export function Notifications() {
  const { state } = useBank();
  return (
    <>
      <Heading title="الإشعارات" subtitle="آخر المستجدات في حسابك." />
      {state.notifications.map((n) => (
        <div key={n.id} className="transaction">
          <div className="transaction-icon">
            <CheckCircle className="h-4 w-4" />
          </div>
          <div>
            <p className="leading-7">{n.text}</p>
            <small>{new Date(n.date).toLocaleDateString("ar-SA")}</small>
          </div>
        </div>
      ))}
    </>
  );
}
export function Profile() {
  const { state, act, busy } = useBank();
  return (
    <>
      <Heading title="الملف الشخصي" subtitle="معلومات الحساب والملف المالي." />
      <div className="max-w-xl space-y-6">
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-xl bg-cream">
            <UserRound className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-xl font-medium">{state.name}</h3>
            <p className="text-xs text-muted-foreground">الحساب {state.customer}</p>
          </div>
        </div>
        <label className="field-label">اختيار الحساب</label>
        <select
          className="field"
          value={state.customer}
          disabled={busy}
          onChange={(e) => act({ kind: "customer", id: e.target.value })}
        >
          <option value="A">لينا — العمليات المصرفية</option>
          <option value="B">نورة — تمويل السيارة</option>
          <option value="C">سارة — التزامات مرتفعة وحماية المدفوعات</option>
        </select>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "A", name: "لينا" },
            { id: "B", name: "نورة" },
            { id: "C", name: "سارة" },
          ].map((customer) => (
            <Button
              key={customer.id}
              size="sm"
              variant={state.customer === customer.id ? "default" : "outline"}
              disabled={busy}
              onClick={() => act({ kind: "customer", id: customer.id })}
            >
              {customer.name}
            </Button>
          ))}
        </div>
        <p className="text-xs leading-7 text-muted-foreground">
          يعرض اختيار الحساب أرصدته وملفه المالي، مع الحفاظ على سجلات الحسابات الأخرى.
        </p>
        <Button
          onClick={() =>
            act({ kind: "role", role: state.demoRole === "customer" ? "employee" : "customer" })
          }
        >
          دخول ك{state.demoRole === "customer" ? "موظف" : "عميلة"}
        </Button>
      </div>
    </>
  );
}
export function TransactionPage() {
  return (
    <>
      <Heading title="سجل العمليات" subtitle="كل حركة في حسابك، بتفاصيل واضحة." />
      <Transactions all />
    </>
  );
}
