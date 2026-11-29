import { useState } from "react";
import { ArrowLeftRight, UserRound, Wallet, X, UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountBeneficiaries } from "@/lib/banking/state";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { money } from "@/lib/banking/engine";
import { searchBeneficiaries, transferBeneficiaryName } from "@/lib/banking/beneficiary-search";
import { parseAmount } from "@/lib/banking/pre-assessment";
import { bankingErrors } from "@/lib/banking/errors";
import { useBank } from "./provider";

type Draft = {
  amount: number | null;
  recipient: string;
  account: boolean;
  query: string;
  choosing: boolean;
};
export function useChatTransfer(notice: (text: string, role?: "user" | "assistant") => void) {
  const { state, act, busy } = useBank();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [amountText, setAmountText] = useState("");
  const [adding, setAdding] = useState(false);
  const [beneficiary, setBeneficiary] = useState({ name: "", bank: "مصرف الإنماء", last: "" });
  const available = accountBeneficiaries(state).filter((b) => b.id !== `demo-${state.customer}`);
  const matches = searchBeneficiaries(available, draft?.query ?? "");
  const selected = available.find((b) => b.id === draft?.recipient);
  function matchNotice(query: string, count: number) {
    notice(!query ? "يرجى اختيار مستفيد للتحويل." : count === 0
      ? "لم يتم العثور على مستفيد مطابق للاسم المدخل."
      : count > 1 ? `يوجد أكثر من مستفيد باسم ${query}. يُرجى اختيار المستفيد المقصود:`
      : "يرجى مراجعة هوية المستفيد ومبلغ التحويل واختيار الحساب المصدر.");
  }
  function start(text?: string) {
    const query = transferBeneficiaryName(text ?? "");
    const found = query ? searchBeneficiaries(available, query) : [];
    if (text) notice(text, "user");
    setDraft({
      amount: parseAmount(text ?? ""),
      recipient: found.length === 1 ? (found[0]?.id ?? "") : "",
      account: false,
      query,
      choosing: Boolean(query),
    });
    setAmountText("");
    matchNotice(query, found.length);
  }
  function cancel() {
    setDraft(null);
    setAmountText("");
    setAdding(false);
    notice("تم إلغاء العملية.");
  }
  function answer(text: string) {
    if (!draft) return;
    notice(text, "user");
    if (!draft.recipient) {
      const query = transferBeneficiaryName(text) || (parseAmount(text) === null ? text : "");
      if (query) {
        const found = searchBeneficiaries(available, query);
        setDraft({ ...draft, query, choosing: true, recipient: found.length === 1 ? (found[0]?.id ?? "") : "", amount: parseAmount(text) ?? draft.amount });
        matchNotice(query, found.length);
        return;
      }
    }
    const value = parseAmount(text);
    if (value === null || value <= 0) {
      notice(bankingErrors.invalidAmount);
      return;
    }
    setAmountText("");
    setDraft({ ...draft, amount: value });
  }
  const card = draft ? (
    <>
      <section
        aria-label="بيانات التحويل"
        className="chat-context space-y-3 rounded-md border border-border bg-card p-3"
      >
        <h3 className="flex items-center gap-2 font-semibold">
          <ArrowLeftRight className="h-5 w-5" />
          بيانات التحويل
        </h3>
        {!draft.recipient ? (
          <>
            {!draft.choosing ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setDraft({ ...draft, choosing: true, query: "" })}
              >
                <UserRound />
                اختيار المستفيد
              </Button>
            ) : (
              <>
                <label className="block space-y-2">
                  <span>المستفيد</span>
                  <input
                    className="field"
                    aria-label="البحث عن المستفيد"
                    value={draft.query}
                    onChange={(event) => setDraft({ ...draft, query: event.target.value })}
                  />
                </label>
                <div className="chat-beneficiary-list space-y-2">
                  {matches.map((b) => (
                      <Button
                        key={b.id}
                        type="button"
                        variant="outline"
                         className="grid h-auto min-h-12 w-full grid-cols-[16px_minmax(0,1fr)_auto] gap-2 whitespace-normal px-2 text-start"
                        onClick={() => {
                          setDraft({ ...draft, recipient: b.id });
                          notice(`تم اختيار ${b.name}، ${b.bank}، الحساب المنتهي بـ ${b.last}.`);
                        }}
                      >
                        <UserRound className="shrink-0" />
                         <span className="min-w-0">
                          {b.name}
                          <span className="block text-sm text-muted-foreground">
                            {b.bank} · ****{b.last}
                          </span>
                         <span className="ms-auto shrink-0 text-sm">اختيار</span>
                        </span>
                      </Button>
                    ))}
                  {!matches.length && <p>لم يتم العثور على مستفيد مطابق للاسم المدخل.</p>}
                </div>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setBeneficiary({ name: "", bank: "مصرف الإنماء", last: "" });
                setAdding(true);
              }}
            >
              <UserRoundPlus />
              إضافة مستفيد
            </Button>
            {draft.query && !matches.length && <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft({ ...draft, query: "", choosing: true })}>البحث باسم آخر</Button>}
          </>
        ) : (
          <div className="space-y-2">
            <p>{selected?.name}</p>
            <p className="text-sm text-muted-foreground">{selected?.bank} · ****{selected?.last}</p>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft({ ...draft, recipient: "", choosing: true })}>تغيير المستفيد</Button>
          </div>
        )}
        {!draft.account ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDraft({ ...draft, account: true });
              notice("تم اختيار الحساب الجاري للتحويل.");
            }}
          >
            <Wallet />
            اختيار الحساب — الجاري
          </Button>
        ) : (
          <p className="text-muted-foreground">الحساب الجاري · الرصيد {money(state.balance)} ر.س</p>
        )}
        <label className="block space-y-2">
          <span>مبلغ التحويل</span>
          <input
            className="field"
            inputMode="decimal"
            aria-label="مبلغ التحويل في المحادثة"
            placeholder="إدخال المبلغ"
            value={amountText || (draft.amount === null ? "" : String(draft.amount))}
            onChange={(event) => {
              setAmountText(event.target.value);
              setDraft({ ...draft, amount: parseAmount(event.target.value) });
            }}
          />
        </label>
        {draft.amount !== null && draft.amount > state.balance && (
          <p role="alert" className="text-destructive">
            {bankingErrors.insufficientBalance}
          </p>
        )}
        {draft.amount !== null && draft.amount <= 0 && (
          <p role="alert" className="text-destructive">
            {bankingErrors.invalidAmount}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={
              busy ||
              !draft.account ||
              !draft.recipient ||
              draft.amount === null ||
              draft.amount <= 0 ||
              draft.amount > state.balance
            }
            onClick={async () => {
              if (draft.amount === null) return;
              const result = await act(
                {
                  kind: "prepare",
                  operation: "transfer",
                  source: "current",
                  destination: draft.recipient,
                  amount: draft.amount,
                  initiated_from: "chat",
                },
                notice,
              );
              if (result) {
                setDraft(null);
                setAmountText("");
              }
            }}
          >
            مراجعة التحويل
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={cancel}>
            <X />
            إلغاء
          </Button>
        </div>
      </section>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent dir="rtl">
          <DialogTitle>إضافة مستفيد</DialogTitle>
          <DialogDescription>بيانات مستفيد للحساب التجريبي.</DialogDescription>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const result = await act({ kind: "addBeneficiary", beneficiary });
              const added = result?.savedBeneficiaries.at(-1);
              if (!result || !added) return;
              setDraft((previous) => (previous ? { ...previous, recipient: added.id } : previous));
              setAdding(false);
              notice(`تم حفظ المستفيد ${added.name} واختياره. يرجى مراجعة بيانات التحويل.`);
            }}
          >
            <label className="block space-y-2">
              <span>اسم المستفيد</span>
              <input
                className="field"
                aria-label="اسم المستفيد الجديد"
                required
                minLength={2}
                maxLength={100}
                value={beneficiary.name}
                onChange={(event) => setBeneficiary({ ...beneficiary, name: event.target.value })}
              />
            </label>
            <label className="block space-y-2">
              <span>المصرف</span>
              <select
                className="field"
                aria-label="مصرف المستفيد الجديد"
                value={beneficiary.bank}
                onChange={(event) => setBeneficiary({ ...beneficiary, bank: event.target.value })}
              >
                {["مصرف الإنماء", "مصرف الراجحي", "البنك الأهلي السعودي"].map((bank) => (
                  <option key={bank}>{bank}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span>آخر أربعة أرقام من الحساب التجريبي</span>
              <input
                className="field"
                aria-label="آخر أربعة أرقام من حساب المستفيد"
                inputMode="numeric"
                dir="ltr"
                required
                pattern="[0-9]{4}"
                maxLength={4}
                value={beneficiary.last}
                onChange={(event) =>
                  setBeneficiary({
                    ...beneficiary,
                    last: event.target.value
                      .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
                      .replace(/\D/g, ""),
                  })
                }
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                حفظ المستفيد
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setAdding(false);
                  notice("تم إلغاء إضافة المستفيد.");
                }}
              >
                إلغاء
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  ) : null;
  return { active: Boolean(draft), start, answer, cancel, card };
}
