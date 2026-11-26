import Link from "next/link";

import styles from "./settings-tabs.module.css";

export function SettingsTabs({
  tabs,
  activeHref,
}: Readonly<{
  tabs: readonly Readonly<{ label: string; href: string }>[];
  activeHref: string;
}>) {
  return (
    <nav className={styles.tabs} aria-label="Settings sections">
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
