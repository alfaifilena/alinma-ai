import { createFileRoute } from "@tanstack/react-router";
import { ProductList } from "@/components/banking/financing";
import { pageHead } from "@/lib/banking/metadata";
import { categories } from "@/lib/banking/catalog";
export const Route = createFileRoute("/financing/category/$categoryId")({
  head: ({ params }) =>
    pageHead(
      categories.find((p) => p.id === params.categoryId)?.name ?? "التمويل",
      "تفاصيل خيارات التمويل والحسبة التجريبية للإنماء الذكي.",
    ),
  component: Page,
});
function Page() {
  const { categoryId } = Route.useParams();
  return <ProductList categoryId={categoryId} />;
}
