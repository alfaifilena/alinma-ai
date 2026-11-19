import { createFileRoute } from "@tanstack/react-router";
import { Notifications } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/notifications")({
  head: () => pageHead("الإشعارات", "الإشعارات في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Notifications,
});
