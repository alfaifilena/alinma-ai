import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasPreviousAppPage, parentPage } from "@/lib/banking/back-navigation";

export function BackArrow({ onBack }: { onBack?: () => void }) {
  const router = useRouter();
  const location = useLocation();
  const buttonProps = {
    variant: "ghost",
    size: "icon",
    className: "h-11 w-11 shrink-0 text-primary",
    "aria-label": "رجوع",
    title: "رجوع",
  } as const;

  if (onBack || hasPreviousAppPage(location.state.__TSR_index)) {
    return (
      <Button {...buttonProps} type="button" onClick={() => {
        if (onBack) onBack();
        else router.history.back();
      }}>
        <ArrowLeft aria-hidden="true" />
      </Button>
    );
  }
  return (
    <Button {...buttonProps} asChild>
      <Link {...parentPage(location.pathname)}><ArrowLeft aria-hidden="true" /></Link>
    </Button>
  );
}