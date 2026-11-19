import { createFileRoute } from "@tanstack/react-router";
import { Savings } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/savings")({
  head: () =>
    pageHead("الادخار الذكي", "الادخار الذكي في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Savings,
});
