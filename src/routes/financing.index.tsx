import { createFileRoute } from "@tanstack/react-router";
import { FinancingHome } from "@/components/banking/financing";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/financing/")({
  head: () => pageHead("التمويل", "خيارات التمويل الشخصي والعقاري والسيارات في الإنماء الذكي."),
  component: FinancingHome,
});
