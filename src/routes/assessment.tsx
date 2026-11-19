import { createFileRoute } from "@tanstack/react-router";
import { Assessment } from "@/components/banking/financing";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/assessment")({
  head: () => pageHead("تقييم الدخل", "تقييم الدخل في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Assessment,
});
