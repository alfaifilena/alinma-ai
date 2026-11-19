import { createFileRoute } from "@tanstack/react-router";
import { TransactionPage } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/transactions")({
  head: () =>
    pageHead("سجل العمليات", "سجل العمليات في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: TransactionPage,
});
