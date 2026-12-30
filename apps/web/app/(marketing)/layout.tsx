import Image from "next/image";
import type { ReactNode } from "react";
import { MarketingConsent } from "../marketing-consent";
import { collections, groups } from "./catalog";
import s from "./editorial.module.css";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={s.page}>
      <a href="#content" className={s.skip}>
        Skip to content
      </a>
      <header className={s.top}>
        <a href="/" className={s.brand} aria-label="SignFlow home">
          <Image
            src="/brand/signflow-mark.svg"
            width={28}
            height={28}
            alt=""
            priority
          />
          signflow
        </a>
        <nav aria-label="Resources">
          {groups.map((group) => (
            <a href={"/" + group} key={group}>
              {collections[group].label}
            </a>
          ))}
          <a href="/#pricing">Pricing</a>
        </nav>
        <a className={s.button} href="/free-trial">
          Free trial <span aria-hidden>↗</span>
        </a>
      </header>
      <main id="content">{children}</main>
      <footer className={s.foot}>
        <a href="/">© SignFlow</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/privacy#cookie-settings">Cookie settings</a>
        <a href="/terms">Terms of Use</a>
        <a href="/refund">Refund Policy</a>
      </footer>
      <MarketingConsent />
    </div>
  );
}
