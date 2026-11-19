import { createFileRoute } from "@tanstack/react-router";
import { Profile } from "@/components/banking/workflows";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/profile")({
  head: () =>
    pageHead("الملف الشخصي", "الملف الشخصي في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Profile,
});
