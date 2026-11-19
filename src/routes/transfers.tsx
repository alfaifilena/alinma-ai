import { createFileRoute } from "@tanstack/react-router";
import { Transfers } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/transfers")({
  head: () => pageHead("التحويلات", "التحويلات في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Transfers,
});
