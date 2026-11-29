import { ArrowLeftRight, ReceiptText, Wallet, Landmark, Coins, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";

export const chatQuickActions = [
  { id: "transfer", label: "تحويل", icon: ArrowLeftRight, prompt: "أرغب في تحويل مبلغ إلى مستفيد محفوظ. ما المعلومات المطلوبة؟" },
  { id: "bill", label: "دفع فاتورة", icon: ReceiptText, prompt: "أرغب في دفع فاتورة. اعرض الفواتير المستحقة للمراجعة." },
  { id: "balance", label: "الرصيد", icon: Wallet, prompt: "ما رصيد حسابي الحالي ورصيد الادخار؟" },
  { id: "financing", label: "طلب تمويل", icon: Landmark, prompt: "أرغب في طلب تمويل" },
  { id: "savings", label: "الادخار", icon: Coins, prompt: "ما المبلغ المتاح للادخار مع الحفاظ على تغطية المستحقات ومبلغ الأمان؟" },
  { id: "requests", label: "متابعة طلب", icon: ClipboardList, prompt: "اعرض طلبات التمويل الخاصة بي وحالة كل طلب." },
] as const;
export type ChatQuickAction = (typeof chatQuickActions)[number];

export function ChatQuickActions({ onAction, disabled }: { onAction: (action: ChatQuickAction) => void; disabled: boolean }) {
  return (
    <div className="chat-quick-grid" role="group" aria-label="الخدمات السريعة">
      {chatQuickActions.map((action) => (
        <Button key={action.id} type="button" variant="outline" className="chat-quick-action chat-quick-action--halo" disabled={disabled} onClick={() => onAction(action)}>
          <action.icon aria-hidden="true" />
          <span>{action.label}</span>
        </Button>
      ))}
    </div>
  );
}