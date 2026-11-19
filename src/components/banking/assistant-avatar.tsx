import portrait from "@/assets/saudi-assistant.asset.json";
import { cn } from "@/lib/utils";
export function AssistantAvatar({ className }: { className?: string }) {
  return (
    <img
      src={portrait.url}
      alt="المساعد الذكي"
      className={cn("h-8 w-8 shrink-0 rounded-full object-cover", className)}
    />
  );
}
