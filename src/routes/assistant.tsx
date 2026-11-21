import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Assistant } from "@/components/banking/assistant";
import { pageHead } from "@/lib/banking/metadata";
const search = z.object({
  flow: z.enum(["financing"]).optional(),
  product: z.string().max(40).optional(),
});
export const Route = createFileRoute("/assistant")({
  validateSearch: (input) => search.parse(input),
  head: () =>
    pageHead("المساعد الذكي", "محادثة عربية ذكية مع أدوات مصرفية وقرارات تحتاج تأكيدًا بصريًا."),
  component: Assistant,
});
