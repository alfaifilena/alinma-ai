import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Home,
  ArrowLeftRight,
  ReceiptText,
  Landmark,
  Wallet,
  CalendarClock,
  ClipboardList,
  Bell,
  CreditCard,
  Search,
  ChevronDown,
  ShieldCheck,
  UserRound,
  PanelTop,
  Leaf,
  ArrowUpLeft,
  LogOut,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useState, useEffect, type ReactNode } from "react";
import { confirmationExpired } from "@/lib/banking/confirmation";
import { useBank } from "./provider";
import { AssistantAvatar } from "./assistant-avatar";
import { money } from "@/lib/banking/engine";
import { BackArrow } from "./back-navigation";
import { ThemeToggle } from "./theme-toggle";
import { useChatSession } from "./chat-session";
import { requiresTransferOtp, OTP_MAX_ATTEMPTS } from "@/lib/banking/transfer-otp";
export const navigation = [
  { to: "/", name: "الرئيسية", icon: Home },
  { to: "/transfers", name: "التحويلات", icon: ArrowLeftRight },
  { to: "/payments", name: "المدفوعات", icon: ReceiptText },
  { to: "/cards", name: "البطاقات", icon: CreditCard },
  { to: "/financing", name: "التمويل", icon: Landmark },
  { to: "/savings", name: "الادخار الذكي", icon: Wallet },
  { to: "/upcoming", name: "المستحقات القادمة", icon: CalendarClock },
  { to: "/requests", name: "طلباتي", icon: ClipboardList },
] as const;
export function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark" aria-hidden>
        ا
      </div>
      <div>
        <h1>الإنماء الذكي</h1>
        <small>ALINMA SMART AI</small>
      </div>
    </div>
  );
}
export function BankingShell({ children, launcherAttention, stopLauncherAttention }: {
  children: ReactNode;
  launcherAttention: boolean;
  stopLauncherAttention: () => void;
}) {
  const { state, act, busy } = useBank();
  const path = useLocation({ select: (l) => l.pathname });
  const navigate = useNavigate();
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const [disclosure, setDisclosure] = useState(false);
  useEffect(() => {
    if (path === "/assistant") stopLauncherAttention();
  }, [path, stopLauncherAttention]);
  return (
    <div className="bank-shell" dir="rtl">
      <aside className="bank-sidebar">
        <Link to="/" aria-label="الإنماء الذكي">
          <Brand />
        </Link>
        <nav className="sidebar-menu">
          {navigation.map((n) => (
            <Button
              key={n.to}
              asChild
              variant="ghost"
              className="nav-item"
              data-active={
                path === n.to || (n.to === "/financing" && path.startsWith("/financing"))
              }
            >
              <Link to={n.to}>
                <n.icon />
                {n.name}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="border-t border-border pt-4">
            <Button variant="ghost" className="nav-item" asChild>
              <Link to="/employee">
                <PanelTop />
                بوابة الموظف
                <ArrowUpLeft className="mr-auto" />
              </Link>
            </Button>
            <Button variant="ghost" className="nav-item" asChild>
              <Link to="/profile">
                <UserRound />
                الملف الشخصي
              </Link>
            </Button>
          </div>
        </div>
      </aside>
      <div className="bank-main">
        <header className="bank-header">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-cream text-sm font-medium">
              ل ف
            </div>
            <div>
              <p className="text-sm font-medium">
                أهلًا، {state.name.split(" ")[0]} <span className="text-coral">✦</span>
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {state.demoRole === "employee" ? "حساب الموظف" : "حساب العميلة"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              aria-label="تسجيل الخروج"
              title="تسجيل الخروج"
              disabled={busy}
              onClick={async () => {
                if (path === "/assistant")
                  await navigate({ to: "/assistant", search: {}, replace: true });
                await act({ kind: "endChatSession" });
              }}
            >
              <LogOut className="h-5 w-5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:flex"
              disabled={busy}
              onClick={() =>
                act({ kind: "role", role: state.demoRole === "customer" ? "employee" : "customer" })
              }
            >
              <UserRound />
              {state.demoRole === "customer" ? "الانتقال إلى الموظف" : "الانتقال إلى العميلة"}
              <ChevronDown />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="بحث"
              title="بحث"
              onClick={() => setSearch(true)}
            >
              <Search className="h-5 w-5" />
            </Button>
            <Button asChild variant="ghost" size="icon" className="relative" aria-label="الإشعارات">
              <Link to="/notifications">
                <Bell className="h-5 w-5" />
                <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-coral" />
              </Link>
            </Button>
          </div>
        </header>
        <main className="page-body">
          <div className="app-notice-access">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDisclosure(true)}
              aria-label="حول التطبيق — الإفصاح"
              title="حول التطبيق — الإفصاح"
            >
              <Info aria-hidden="true" />
              حول التطبيق
            </Button>
          </div>
          {path !== "/" && (
            <div className="mb-3 flex justify-start">
              <BackArrow />
            </div>
          )}
          {children}
        </main>
      </div>
      <nav className="bottom-nav">
        {navigation
          .filter((n) => ["/", "/transfers", "/payments", "/financing"].includes(n.to))
          .map((n) => (
            <Link key={n.to} to={n.to} data-active={path === n.to}>
              <n.icon />
              {n.name}
            </Link>
          ))}
      </nav>
      <Dialog open={disclosure} onOpenChange={setDisclosure}>
        <DialogContent dir="rtl">
          <DialogTitle>حول التطبيق</DialogTitle>
          <DialogDescription className="leading-8">
            الإنماء الذكي نموذج أولي لعرض تجربة مصرفية. جميع العمليات والأرصدة المعروضة محاكاة، ولا
            تُنفذ معاملات مالية حقيقية أو موافقات تمويلية رسمية. التطبيق ليس خدمة رسمية لمصرف
            الإنماء ولا يمثل المصرف.
          </DialogDescription>
          <Button type="button" onClick={() => setDisclosure(false)}>
            إغلاق
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={search} onOpenChange={setSearch}>
        <DialogContent dir="rtl">
          <DialogTitle>ابحثي في خدماتك</DialogTitle>
          <DialogDescription>الخدمات المصرفية والتمويل والادخار</DialogDescription>
          <input
            className="field"
            placeholder="اسم الخدمة"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          {navigation
            .filter((n) => n.name.includes(term))
            .map((n) => (
              <Button key={n.to} variant="ghost" asChild onClick={() => setSearch(false)}>
                <Link to={n.to}>{n.name}</Link>
              </Button>
            ))}
        </DialogContent>
      </Dialog>
      {path !== "/assistant" && (
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="assistant-float"
          aria-label="المساعد الذكي"
          title="المساعد الذكي"
          data-attention={launcherAttention}
          onAnimationEnd={stopLauncherAttention}
          onPointerDown={stopLauncherAttention}
          onPointerEnter={stopLauncherAttention}
          onFocus={stopLauncherAttention}
        >
          <Link to="/assistant">
            <AssistantAvatar className="h-12 w-12" />
          </Link>
        </Button>
      )}
      <Confirmation />
    </div>
  );
}
export function Heading({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
export function SectionTitle({
  title,
  to,
  label = "عرض الكل",
}: {
  title: string;
  to?: (typeof navigation)[number]["to"] | "/transactions";
  label?: string;
}) {
  return (
    <div className="section-title">
      <h3>{title}</h3>
      {to && (
        <Button asChild variant="link" size="sm">
          <Link to={to}>
            {label}
            <ArrowUpLeft />
          </Link>
        </Button>
      )}
    </div>
  );
}
function Confirmation() {
  const { state, act, busy } = useBank();
  const { active, initialPendingId, isCurrent, setMessages } = useChatSession();
  // A prior chat's pending ledger entry is not a new conversational confirmation.
  const pending = state.pending;
  const p =
    pending?.initiated_from === "chat" && (!active || pending.id === initialPendingId)
      ? null
      : pending;
  const [receipt, setReceipt] = useState("");
  const [dismissed, setDismissed] = useState("");
  const [now, setNow] = useState(Date.now());
  const [otp, setOtp] = useState("");
  const [verificationError, setVerificationError] = useState("");
  useEffect(() => { setOtp(""); setVerificationError(""); }, [p?.id, p?.otp?.code]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const expired = p ? confirmationExpired(p, now) : false;
  const needsOtp = requiresTransferOtp(p);
  const otpExpired = p?.otp ? now >= Date.parse(p.otp.expiresAt) : false;
  const otpLocked = (p?.otp?.attempts ?? 0) >= OTP_MAX_ATTEMPTS;
  const fromSavings = p?.kind === "protect" || (p?.kind === "internal" && p.source === "savings");
  return (
    <>
      {p && dismissed === p.id && (
        <Button onClick={() => setDismissed("")} className="fixed bottom-24 right-6 z-40">
          متابعة تأكيد العملية
        </Button>
      )}
      <Dialog
        open={!!p && dismissed !== p.id}
        onOpenChange={(open) => {
          if (!open && p && !busy) setDismissed(p.id);
        }}
      >
        <DialogContent dir="rtl">
          <DialogTitle>
            {p?.otp ? "التحقق من" : "تأكيد"}{" "}
            {p?.kind === "card"
              ? "تغيير حالة البطاقة"
              : p?.kind === "internal"
                ? "التحويل بين حساباتي"
                : p?.kind === "transfer"
                  ? "التحويل"
                  : p?.kind === "bill"
                    ? "دفع الفاتورة"
                    : p?.kind === "save"
                      ? "الادخار"
                      : "تغطية المستحقات"}
          </DialogTitle>
          <DialogDescription>{p?.otp ? "أدخلي رمز التحقق لإتمام التحويل. لم يُخصم المبلغ بعد." : "يرجى مراجعة التفاصيل قبل التأكيد."}</DialogDescription>
          {expired && (
            <p role="alert" className="text-sm text-destructive">
              انتهت صلاحية التأكيد. جدّدي التأكيد لمراجعة العملية نفسها دون بدء المحادثة من جديد.
            </p>
          )}
          <div className="space-y-4 py-3">
            <div className="flex justify-between gap-4 text-sm">
              <span className="text-muted-foreground">الوجهة</span>
              <span>{p?.label}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">المبلغ</span>
              <strong>{money(p?.amount ?? 0)} ر.س</strong>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">الحساب المحوّل منه</span>
              <span>{fromSavings ? "حساب الادخار" : "الجاري •••• 4000"}</span>
            </div>
            {!p?.otp && <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">الرصيد المتاح</span>
              <span>{money(fromSavings ? state.savings : state.balance)} ر.س</span>
            </div>}
            {!p?.otp && <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">الرسوم</span>
              <span>0.00 ر.س</span>
            </div>}
          </div>
          {p?.otp && (
            <div className="space-y-3">
              <div role="status" className="rounded-md border border-border bg-accent p-3">
                <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5" />إشعار التحقق — رمز تجريبي</p>
                <p dir="ltr" className="my-2 text-center text-2xl font-bold tracking-normal" aria-label="رمز التحقق التجريبي">{p.otp.code}</p>
                <p className="text-sm text-muted-foreground">{otpExpired ? "انتهت صلاحية الرمز." : `الرمز صالح لمدة ${Math.min(120, Math.max(0, Math.ceil((Date.parse(p.otp.expiresAt) - now) / 1000)))} ثانية.`}</p>
              </div>
              <label className="block space-y-2">
                <span>رمز التحقق</span>
                <input className="field text-center" dir="ltr" inputMode="numeric" autoComplete="one-time-code" aria-label="أدخلي رمز التحقق" maxLength={6} disabled={busy} value={otp} onChange={(event) => { setVerificationError(""); setOtp(event.target.value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632)).replace(/\D/g, "")); }} />
              </label>
              {verificationError && <p role="alert" className="text-destructive">{verificationError}</p>}
              {(otpExpired || otpLocked) && <p role="alert" className="text-destructive">{otpLocked ? "تم تجاوز عدد المحاولات. يرجى طلب رمز جديد." : "انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد."}</p>}
              {(otpExpired || otpLocked) && !expired && <Button type="button" variant="outline" disabled={busy} onClick={async () => { const result = await act({ kind: "requestOtp", id: p.id }); if (result) { setOtp(""); setVerificationError(""); } }}>طلب رمز جديد</Button>}
            </div>
          )}
          <Button
            type="button"
            disabled={busy || expired || (needsOtp && !!p?.otp && (otp.length !== 6 || otpExpired || otpLocked))}
            onClick={async () => {
              if (!p) return;
              if (needsOtp && !p.otp) {
                await act({ kind: "requestOtp", id: p.id }, setVerificationError);
                return;
              }
              const result = await act({ kind: "confirm", id: p.id, ...(needsOtp ? { otp } : {}) }, (message) => {
                setVerificationError(message);
                if (p.initiated_from === "chat" && isCurrent())
                  setMessages((previous) => [
                    ...previous,
                    {
                      id: crypto.randomUUID(),
                      role: "assistant",
                      parts: [{ type: "text", text: message }],
                    },
                  ]);
              });
              if (result?.executed.includes(p.id) && (p.initiated_from !== "chat" || isCurrent()))
                setReceipt(p.id);
            }}
          >
            {busy ? "جارٍ التحقق…" : p?.otp ? "تحقق وإتمام التحويل" : needsOtp ? "تأكيد وإرسال رمز التحقق" : "تأكيد العملية"}
          </Button>
          {expired && (
            <Button
              disabled={busy}
              onClick={() => {
                if (p) act({ kind: "renew", id: p.id });
              }}
            >
              تجديد التأكيد
            </Button>
          )}
          <Button
            disabled={busy}
            variant="outline"
            type="button"
            onClick={async () => {
              if (!p) return;
              const result = await act({ kind: "cancel", id: p.id });
              if (result && !result.pending && p.initiated_from === "chat" && isCurrent())
                setMessages((previous) => [...previous, { id: crypto.randomUUID(), role: "assistant", parts: [{ type: "text", text: "تم إلغاء العملية." }] }]);
            }}
          >
            إلغاء
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={!!receipt} onOpenChange={() => setReceipt("")}>
        <DialogContent dir="rtl">
          <DialogTitle>تمت العملية بنجاح</DialogTitle>
          <DialogDescription>تم تحديث الرصيد وسجل العمليات.</DialogDescription>
          <div className="py-5 text-center">
            <ShieldCheck className="mx-auto mb-4 h-12 w-12 text-success" />
            <p className="text-sm">رقم الإيصال</p>
            <p dir="ltr" className="mt-2 break-all text-sm text-muted-foreground">
              {receipt}
            </p>
          </div>
          <Button onClick={() => setReceipt("")}>تم</Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
