import { createFileRoute } from "@tanstack/react-router";
import { Assistant } from "@/components/banking/assistant";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/assistant")({
  head: () =>
    pageHead("المساعد الذكي", "محادثة عربية ذكية مع أدوات مصرفية وقرارات تحتاج تأكيدًا بصريًا."),
  component: Assistant,
});
