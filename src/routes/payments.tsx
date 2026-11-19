import { createFileRoute } from "@tanstack/react-router";
import { Payments } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/payments")({
  head: () => pageHead("المدفوعات", "المدفوعات في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Payments,
});
