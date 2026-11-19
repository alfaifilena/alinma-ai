import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("alinma-theme");
      const night = saved === "dark";
      setDark(night);
      document.documentElement.classList.toggle("dark", night);
    } catch { /* Keep light mode when browser storage is unavailable. */ }
  }, []);
  const label = dark ? "الوضع النهاري" : "الوضع الليلي";
  return <Button type="button" variant="ghost" size="icon" aria-label={label} title={label}
    className="h-11 w-11 text-primary" aria-pressed={dark} onClick={() => {
      const next = !dark;
      setDark(next);
      document.documentElement.classList.toggle("dark", next);
      try { localStorage.setItem("alinma-theme", next ? "dark" : "light"); }
      catch { /* Theme still applies for this visit. */ }
    }}>
    {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
  </Button>;
}