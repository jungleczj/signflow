"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

import styles from "./settings-tabs.module.css";

export function SettingsTabs({
  tabs,
  activeHref,
  ariaLabel = "Settings sections",
}: Readonly<{
  tabs: readonly Readonly<{ label: string; href: string }>[];
  activeHref: string;
  ariaLabel?: string;
}>) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLAnchorElement>(
      '[aria-current="page"]',
    );
    if (!nav || !active) return;

    const navBounds = nav.getBoundingClientRect();
    const activeBounds = active.getBoundingClientRect();
    if (activeBounds.left < navBounds.left + 4) {
      nav.scrollLeft += activeBounds.left - navBounds.left - 4;
    } else if (activeBounds.right > navBounds.right - 4) {
      nav.scrollLeft += activeBounds.right - navBounds.right + 4;
    }
  }, [activeHref]);

  return (
    <nav ref={navRef} className={styles.tabs} aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === activeHref ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
