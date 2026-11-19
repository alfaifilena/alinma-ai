import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/banking/dashboard";
import { pageHead } from "@/lib/banking/metadata";
import villa from "@/assets/alinma-villa.asset.json";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      ...pageHead("الرئيسية", "الرئيسية في الإنماء الذكي، تجربة مصرفية عربية تجريبية.").meta,
      { property: "og:image", content: villa.url },
      { name: "twitter:image", content: villa.url },
    ],
  }),
  component: Dashboard,
});
