"use client";

import { Moon, Sun } from "lucide-react";
import { THEME_KEY } from "./theme-script";

export function ThemeToggle() {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark"
      className="grid size-10 place-items-center rounded-control text-soft transition-colors hover:bg-sunk hover:text-ink"
    >
      <Moon aria-hidden className="size-5 dark-only:hidden" />
      <Sun aria-hidden className="hidden size-5 dark-only:block" />
    </button>
  );
}
