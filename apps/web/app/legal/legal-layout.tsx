import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./legal.module.css";

/**
 * Shared shell for the three public legal documents. It deliberately mirrors
 * the accepted landing page's light canvas and dark footer, and reuses the app
 * CSS variables so it inherits the existing light/dark theme contract. No
 * product data, session, or tenant state is read here — these pages are fully
 * public and safe to index.
 */

export type LegalDoc = "privacy" | "terms" | "refund";

const DOCUMENTS: ReadonlyArray<{ key: LegalDoc; label: string; href: string }> = [
  { key: "privacy", label: "Privacy Policy", href: "/privacy" },
  { key: "terms", label: "Terms of Use", href: "/terms" },
  { key: "refund", label: "Refund Policy", href: "/refund" },
];

export function LegalLayout({
  active,
  title,
  updated,
  intro,
  children,
}: Readonly<{
  active: LegalDoc;
  title: string;
  updated: string;
  intro: string;
  children: ReactNode;
}>) {
  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link className={styles.brand} href="/" aria-label="SignFlow home">
            <Image
              alt=""
              aria-hidden="true"
              className={styles.brandMark}
              height={40}
              priority
              src="/brand/signflow-mark.svg"
              width={40}
            />
            <span>signflow</span>
          </Link>
          <Link className={styles.backLink} href="/">
            Back to home
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <article className={styles.article}>
          <p className={styles.eyebrow}>Legal</p>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.updated}>Last updated: {updated}</p>
          <p className={styles.intro}>{intro}</p>
          {children}
        </article>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <nav className={styles.footerLinks} aria-label="Legal documents">
            {DOCUMENTS.map((doc) => (
              <Link
                key={doc.key}
                href={doc.href}
                className={
                  doc.key === active ? styles.footerLinkActive : styles.footerLink
                }
                aria-current={doc.key === active ? "page" : undefined}
              >
                {doc.label}
              </Link>
            ))}
          </nav>
          <span className={styles.copyright}>
            © 2026 SignFlow. All rights reserved.
          </span>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  heading,
  children,
}: Readonly<{ heading: string; children: ReactNode }>) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{heading}</h2>
      {children}
    </section>
  );
}
