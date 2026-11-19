import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  ReceiptText,
  Landmark,
  Eye,
  EyeOff,
  ChevronLeft,
  ArrowDownLeft,
  ArrowUpLeft,
  CreditCard,
  Wallet,
  CalendarDays,
  Leaf,
  ShieldCheck,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useBank } from "./provider";
import { Heading, SectionTitle } from "./shell";
import { money } from "@/lib/banking/engine";
import { AssistantAvatar } from "./assistant-avatar";
import villa from "@/assets/alinma-villa.asset.json";
export function BankCard() {
  const { state } = useBank();
  return (
    <div className="bank-card">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          الإنماء <span className="text-[8px] opacity-70">alinma</span>
        </span>
        <span className="text-[8px] opacity-70">مدى الكلاسيكية</span>
      </div>
      <div className="mt-5 flex items-center gap-2">
        <div className="card-chip" />
        <span className="text-xs opacity-70">)))</span>
      </div>
      <div dir="ltr" className="mt-4 text-center text-[15px] tracking-widest">
        •••• &nbsp; •••• &nbsp; •••• &nbsp; 3835
      </div>
      <div className="mt-3 flex items-end justify-between">
        <span className="text-[9px] opacity-80">{state.name}</span>
        <span className="font-bold italic text-lg">VISA</span>
      </div>
    </div>
  );
}
export function Transactions({ all = false }: { all?: boolean }) {
  const { state } = useBank();
  return (
    <>
      {state.transactions.slice(0, all ? 100 : 4).map((t) => (
        <div className="transaction" key={t.id}>
          <div className="transaction-icon">
            {t.amount > 0 ? (
              <ArrowDownLeft className="h-4 w-4" />
            ) : t.type === "transfer" ? (
              <ArrowUpLeft className="h-4 w-4" />
            ) : (
              <ReceiptText className="h-4 w-4" />
            )}
          </div>
          <div>
            <p>{t.name}</p>
            <small>
              {new Date(t.date).toLocaleDateString("ar-SA", {
                day: "numeric",
                month: "long",
                calendar: "gregory",
              })}{" "}
              · {t.type === "income" ? "إيداع" : "عملية مكتملة"}
            </small>
          </div>
          <strong dir="ltr" className={`transaction-amount ${t.amount > 0 ? "text-success" : ""}`}>
            {t.amount > 0 ? "+" : "−"} {money(Math.abs(t.amount))}
            <span className="mr-1 text-[10px] font-normal">ر.س</span>
          </strong>
        </div>
      ))}
    </>
  );
}
export function Dashboard() {
  const { state } = useBank();
  const [visible, setVisible] = useState(true);
  return (
    <>
      <Heading title="كل شيء يبدأ من هنا" subtitle="أموالك، أهدافك، ومستقبلك المالي في مكان واحد.">
        <span className="desktop-date flex items-center gap-2 text-xs text-muted-foreground">
          <CalendarDays className="h-4 w-4" />
          الخميس، 19 نوفمبر 2026
        </span>
      </Heading>
      <div className="dashboard-grid">
        <div className="space-y-6">
          <div>
            <section className="panel account-panel">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium">الحساب الجاري</span>
                <span className="status">نشط</span>
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">رصيدك المتاح</p>
              <div className="flex items-center gap-3">
                <span className="balance" dir="ltr">
                  {visible ? money(state.balance) : "••••••"} <span className="currency">ر.س</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={visible ? "إخفاء الرصيد" : "إظهار الرصيد"}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </Button>
              </div>
              <div className="account-bottom">
                <span className="text-xs text-muted-foreground" dir="ltr">
                  SA •••• •••• •••• 4000
                </span>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/transactions">
                    تفاصيل الحساب
                    <ChevronLeft />
                  </Link>
                </Button>
              </div>
            </section>
            <div className="quick-actions">
              {[
                { name: "تحويل", to: "/transfers", icon: ArrowLeftRight },
                { name: "دفع الفواتير", to: "/payments", icon: ReceiptText },
                { name: "التمويل", to: "/financing", icon: Landmark },
                { name: "المساعد الذكي", to: "/assistant", icon: AssistantAvatar },
              ].map((q) => (
                <div className="quick-action" key={q.to}>
                  <Button asChild className="quick-icon" size="icon">
                    <Link to={q.to} aria-label={q.name}>
                      <q.icon />
                    </Link>
                  </Button>
                  <span>{q.name}</span>
                </div>
              ))}
            </div>
            <section className="finance-banner">
              <img src={villa.url} alt="منزل سعودي حديث لعرض التمويل العقاري" />
              <div className="banner-content">
                <p className="banner-kicker">طموحك اليوم، واقعك بكرة</p>
                <h3>تمويل يناسب احتياجك</h3>
                <p>
                  مساعد الإنماء الذكي يساعدك تختارين
                  <br />
                  الخيار الأنسب لك ولأهدافك.
                </p>
                <Button asChild variant="cream" size="sm">
                  <Link to="/financing">
                    ابدئي الآن
                    <ArrowUpLeft />
                  </Link>
                </Button>
              </div>
              <div className="banner-pagination">
                <i />
                <i />
                <i />
              </div>
            </section>
          </div>
          <section className="panel">
            <SectionTitle title="آخر العمليات" to="/transactions" />
            <Transactions />
          </section>
          <section className="panel">
            <SectionTitle title="المستحقات القادمة" to="/upcoming" />
            {state.bills
              .filter((b) => !b.paid)
              .slice(0, 2)
              .map((b) => (
                <div key={b.id} className="transaction">
                  <div className="transaction-icon">
                    <CalendarDays className="h-4 w-4" />
                  </div>
                  <div>
                    <p>{b.name}</p>
                    <small>تستحق في {b.due.slice(8)} نوفمبر</small>
                  </div>
                  <strong className="transaction-amount">
                    {money(b.amount)} <small>ر.س</small>
                  </strong>
                </div>
              ))}
          </section>
        </div>
        <div className="space-y-6">
          <section className="panel assistant-panel">
            <div className="mb-3 flex items-center gap-12 justify-between">
              <div className="agent-emblem">
                <AssistantAvatar className="h-12 w-12" />
              </div>
              <span className="rounded-full border border-primary-foreground/20 px-2 py-1 text-[9px]">
                مساعدك المالي
              </span>
            </div>
            <h3 className="mb-2 text-lg font-medium">خطوة أذكى لأموالك</h3>
            <p>
              اسألي، خططي، وأنجزي معاملاتك.
              <br />
              مساعدك هنا، في كل خطوة.
            </p>
            <Button asChild variant="cream" className="mt-5 w-full" size="sm">
              <Link to="/assistant">
                تحدثي مع المساعد
                <ArrowUpLeft />
              </Link>
            </Button>
          </section>
          <section className="panel">
            <SectionTitle title="بطاقاتي" to="/cards" />
            <BankCard />
            <div className="mt-4 flex justify-between items-center">
              <span className="status">{state.cardFrozen ? "موقوفة مؤقتًا" : "البطاقة نشطة"}</span>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/cards">
                  إدارة البطاقة
                  <ChevronLeft />
                </Link>
              </Button>
            </div>
          </section>
          <section className="panel">
            <div className="section-title">
              <h3 className="flex items-center gap-2">
                <Leaf className="h-4 w-4 text-success" />
                ادخارك ينمو معك
              </h3>
              <Button variant="ghost" size="icon" asChild>
                <Link to="/savings" aria-label="تفاصيل الادخار">
                  <ArrowUpLeft />
                </Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">هدفك · صندوق الطوارئ</p>
            <div className="mt-3 flex items-baseline justify-between">
              <strong className="text-2xl" dir="ltr">
                {money(state.savings)} <span className="text-xs font-normal">ر.س</span>
              </strong>
              <span className="text-[10px] text-muted-foreground">من 20,000 ر.س</span>
            </div>
            <div className="savings-line">
              <span />
            </div>
            <p className="text-[10px] text-muted-foreground">كل خطوة صغيرة تصنع فرقًا كبيرًا.</p>
            <Button asChild variant="outline" className="mt-4 w-full" size="sm">
              <Link to="/savings">
                <Plus />
                اكتشفي فرصة الادخار
              </Link>
            </Button>
          </section>
          <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground">
            <ShieldCheck className="h-4 w-4" />
            خصوصيتك وأمانك، أولويتنا
          </div>
        </div>
      </div>
    </>
  );
}
