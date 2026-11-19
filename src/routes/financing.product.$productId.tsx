import { createFileRoute } from "@tanstack/react-router";
import { ProductDetail } from "@/components/banking/financing";
import { pageHead } from "@/lib/banking/metadata";
import { products } from "@/lib/banking/catalog";
export const Route = createFileRoute("/financing/product/$productId")({
  head: ({ params }) =>
    pageHead(
      products.find((p) => p.id === params.productId)?.name ?? "التمويل",
      "تفاصيل خيارات التمويل والحسبة التجريبية للإنماء الذكي.",
    ),
  component: Page,
});
function Page() {
  const { productId } = Route.useParams();
  return <ProductDetail productId={productId} />;
}
