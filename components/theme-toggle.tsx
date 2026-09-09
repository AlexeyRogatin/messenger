"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const isDark = root.classList.toggle("dark");
    localStorage.setItem("theme", isDark ? "dark" : "light");
  };

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={toggle}
      aria-label="Переключить тему"
      title="Переключить тему"
      className="p-2"
    >
      <Moon data-slot="icon" />
      <Sun data-slot="icon" />
    </Button>
  );
}