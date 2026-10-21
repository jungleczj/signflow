"use client";

import { useEffect, useState } from "react";

type ThemePreference = "light" | "dark" | "system";

const LABELS: Record<ThemePreference, string> = {
  light: "Light theme",
  dark: "Dark theme",
  system: "System theme",
};

export function ThemeControl() {
  const [preference, setPreference] = useState<ThemePreference>("system");

  useEffect(() => {
    const saved = window.localStorage.getItem("signflow-theme");
    const next = saved === "light" || saved === "dark" ? saved : "system";
    setPreference(next);
    applyTheme(next);
  }, []);

  function cycle() {
    const next = preference === "system" ? "light" : preference === "light" ? "dark" : "system";
    setPreference(next);
    window.localStorage.setItem("signflow-theme", next);
    applyTheme(next);
  }

  return (
    <button className="icon-button theme-control" type="button" onClick={cycle} aria-label={`${LABELS[preference]}. Change theme`} title={LABELS[preference]}>
      <span aria-hidden="true">{preference === "dark" ? "☾" : preference === "light" ? "☀" : "◐"}</span>
    </button>
  );
}

function applyTheme(preference: ThemePreference) {
  const resolved = preference === "system"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
    : preference;
  document.documentElement.dataset.theme = resolved;
}
