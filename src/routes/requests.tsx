import { createFileRoute } from "@tanstack/react-router";
import { Requests } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/requests")({
  head: () => pageHead("طلباتي", "طلباتي في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Requests,
});
