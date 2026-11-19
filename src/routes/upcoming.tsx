import { createFileRoute } from "@tanstack/react-router";
import { Upcoming } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/upcoming")({
  head: () =>
    pageHead(
      "المستحقات القادمة",
      "المستحقات القادمة في الإنماء الذكي، تجربة مصرفية عربية تجريبية.",
    ),
  component: Upcoming,
});
