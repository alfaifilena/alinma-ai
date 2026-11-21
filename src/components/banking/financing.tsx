import { Link } from "@tanstack/react-router";
import {
  Landmark,
  Car,
  Home,
  ChevronLeft,
  ArrowUpLeft,
  Calculator,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Heading } from "./shell";
import { categories, products } from "@/lib/banking/catalog";
import { editFinancingDraft } from "@/lib/banking/financing-flow";
import { FinancingProgress, useFinancingFlow } from "./financing-flow";
export function FinancingHome() {
  return (
    <>
      <Heading title="تمويل يناسب طموحك" subtitle="اختاري التمويل المناسب لاحتياجاتك." />
      <div className="grid gap-5 md:grid-cols-3">
        {categories.map((c) => (
          <section className="category-item" key={c.id}>
            <div className="transaction-icon">
              {c.id === "estate" ? <Home /> : c.id === "auto" ? <Car /> : <Landmark />}
            </div>
            <h3>{c.name}</h3>
            <p className="mb-6 text-sm text-muted-foreground leading-7">{c.description}</p>
            <p className="mb-5 text-xs text-muted-foreground">
              {products.filter((p) => p.category === c.id).length} خيارات تمويلية
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/financing/category/$categoryId" params={{ categoryId: c.id }}>
                استكشفي الخيارات
                <ChevronLeft />
              </Link>
            </Button>
          </section>
        ))}
      </div>
      <div className="mt-8 flex items-start gap-3 border-t border-border py-6 text-xs leading-7 text-muted-foreground">
        <ShieldCheck className="h-5 w-5 shrink-0" />
        <p>
          المنتجات مستندة إلى فئات مصرف الإنماء. الأسعار والمعادلات افتراضية وغير ملزمة، والتوفر
          وشروط الأهلية تحتاج تحققًا من المصرف. لا يمثل التقييم موافقة ائتمانية.
        </p>
      </div>
      <Button asChild variant="ghost">
        <Link to="/assistant" search={{ flow: "financing" }}>
          <Calculator />
          تقييم مبدئي مع المساعد
        </Link>
      </Button>
    </>
  );
}
export function ProductList({ categoryId }: { categoryId: string }) {
  const c = categories.find((c) => c.id === categoryId);
  return (
    <>
      <Heading
        title={c?.name ?? "خيارات التمويل"}
        subtitle="اختاري المنتج لعرض التفاصيل وتقييم القدرة التمويلية."
      />
      <Button variant="link" asChild className="mb-4">
        <Link to="/financing">جميع الفئات</Link>
      </Button>
      <div className="grid gap-4 md:grid-cols-2">
        {products
          .filter((p) => p.category === categoryId)
          .map((p) => (
            <section key={p.id} className="category-item">
              <h3 className="!mt-0 !text-lg">{p.name}</h3>
              <p className="my-4 text-xs leading-6 text-muted-foreground">
                {p.existing ? "يتطلب تفاصيل التمويل أو العقد القائم." : p.description}
              </p>
              <p className="mb-5 text-[10px] text-muted-foreground">{p.verification}</p>
              <Button variant="outline" asChild>
                <Link to="/financing/product/$productId" params={{ productId: p.id }}>
                  التفاصيل والحاسبة
                  <ChevronLeft />
                </Link>
              </Button>
            </section>
          ))}
      </div>
    </>
  );
}
export function ProductDetail({ productId }: { productId: string }) {
  const product = products.find((p) => p.id === productId);
  const { setDraft } = useFinancingFlow();
  if (!product) return <Heading title="المنتج غير موجود" />;
  return (
    <>
      <Heading title={product.name} subtitle={product.description} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button variant="link" asChild>
          <Link to="/financing/category/$categoryId" params={{ categoryId: product.category }}>
            عرض جميع الخيارات
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={product.url} target="_blank" rel="noreferrer">
            المصدر الرسمي
            <ArrowUpLeft />
          </a>
        </Button>
        <span className="subtle-label">{product.verification}</span>
      </div>
      <section className="panel mb-6">
        <h3 className="mb-2 font-semibold">ابدئي بتقييم مبدئي سريع</h3>
        <p className="mb-4 text-muted-foreground">
          يبدأ المساعد بثلاثة أسئلة ومدة السداد عند الحاجة، ثم يمكنك متابعة الطلب التفصيلي.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/assistant" search={{ flow: "financing", product: product.id }}>
              <Sparkles />
              ابدئي مع المساعد
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/assessment" onClick={() => setDraft((d) => (d.productId === product.id ? d : editFinancingDraft(d, { productId: product.id })))}>
              الانتقال للطلب التفصيلي
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
export { Assessment } from "./financing-wizard";
