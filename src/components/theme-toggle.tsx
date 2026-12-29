"use client";

import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Seçim çerezde tutulur; sunucu ilk HTML'i doğru temayla gönderir ve sayfa açılırken renk sıçramaz. */
export function ThemeToggle() {
  const light = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === "light", () => false);
  return <button type="button" className="theme-toggle" onClick={() => {
    const theme = light ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    document.cookie = `tema=${theme}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  }}>
    <span aria-hidden="true">{light ? "☾" : "☀"}</span> {light ? "Koyu temaya geç" : "Açık temaya geç"}
  </button>;
}
