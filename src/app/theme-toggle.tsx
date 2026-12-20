"use client";

import { MoonIcon, SunIcon } from "./icons";

type Theme = "dark" | "light";

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // The theme still applies for this visit when storage is unavailable.
  }
}

// Moon in light mode, sun in dark. The swap is pure CSS keyed off <html data-theme>.
export function ThemeToggle() {
  function toggle() {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label="Toggle color theme" title="Toggle color theme">
      <span className="theme-toggle-ripple" aria-hidden="true" />
      <span className="theme-icon" aria-hidden="true">
        <MoonIcon className="theme-icon-moon" />
        <SunIcon className="theme-icon-sun" />
      </span>
    </button>
  );
}
