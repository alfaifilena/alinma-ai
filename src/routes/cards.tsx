import { createFileRoute } from "@tanstack/react-router";
import { Cards } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/cards")({
  head: () => pageHead("بطاقاتي", "بطاقاتي في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Cards,
});
