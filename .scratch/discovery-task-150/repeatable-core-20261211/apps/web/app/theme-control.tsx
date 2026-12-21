"use client";

import { useEffect, useState } from "react";

export type SiteTheme = "light" | "dark";
const STORAGE_KEY = "signflow-theme";

export function resolveSiteTheme(saved: string | null, systemDark: boolean): SiteTheme {
  return saved === "light" || saved === "dark"
    ? saved
    : systemDark
      ? "dark"
      : "light";
}

export function oppositeSiteTheme(theme: SiteTheme): SiteTheme {
  return theme === "dark" ? "light" : "dark";
}

function savedTheme(): SiteTheme {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // The switch still works for this page when storage is unavailable.
  }
  return resolveSiteTheme(
    saved,
    window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false,
  );
}

function applyTheme(theme: SiteTheme) {
  document.documentElement.dataset.theme = theme;
}

/** Apply an Appearance preference ("system" resolves from the OS setting). */
export function setSiteAppearance(appearance: "light" | "dark" | "system") {
  const theme =
    appearance === "system"
      ? window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : appearance;
  applyTheme(theme);
  try {
    if (appearance === "system") window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, appearance);
  } catch {
    // Keep the in-page theme when storage is unavailable.
  }
}

export function ThemeControl() {
  const [theme, setTheme] = useState<SiteTheme>("light");

  useEffect(() => {
    const sync = () => {
      const next = savedTheme();
      setTheme(next);
      applyTheme(next);
    };
    const system = window.matchMedia?.("(prefers-color-scheme: dark)");
    sync();
    window.addEventListener("storage", sync);
    system?.addEventListener("change", sync);
    return () => {
      window.removeEventListener("storage", sync);
      system?.removeEventListener("change", sync);
    };
  }, []);

  function toggle() {
    const next = oppositeSiteTheme(theme);
    setTheme(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Keep the selected theme until this page closes.
    }
  }

  const next = oppositeSiteTheme(theme);
  return (
    <button
      className="icon-button theme-control"
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
    </button>
  );
}
