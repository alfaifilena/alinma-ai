import { createFileRoute } from "@tanstack/react-router";
import { Employee } from "@/components/banking/employee";
import { pageHead } from "@/lib/banking/metadata";
export const Route = createFileRoute("/employee")({
  head: () =>
    pageHead("بوابة الموظف", "بوابة الموظف في الإنماء الذكي، تجربة مصرفية عربية تجريبية."),
  component: Employee,
});
