import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/banking/dashboard";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/")({
  head: () => pageHead("الرئيسية", "الرئيسية في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Dashboard,
});
