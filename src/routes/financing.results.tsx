import { createFileRoute } from "@tanstack/react-router";
import { FinancingResults } from "@/components/banking/financing-results";
import { pageHead } from "@/lib/banking/metadata";

export const Route = createFileRoute("/financing/results")({
  head: () =>
    pageHead(
      "نتائج التمويل ومقارنة السيناريوهات",
      "نتائج تقييم القدرة التمويلية ومقارنة ثلاث مدد للمنتج المحدد في الإنماء الذكي، تجربة مصرفية تجريبية.",
    ),
  component: FinancingResults,
});
