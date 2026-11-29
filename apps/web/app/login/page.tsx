import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { LoginForm } from "./login-form";
import { ThemeControl } from "../theme-control";
import styles from "./login.module.css";

export default function LoginPage() {
  return (
    <div className={styles.authPage} data-auth-surface="signflow">
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link
            aria-label="SignFlow home"
            className={styles.brandLink}
            href="/"
          >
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
          <div className={styles.topbarActions}>
            <Link
              className={styles.workspaceLink}
              href="/login?next=%2Fonboarding"
            >
              Start a workspace
            </Link>
            <ThemeControl />
          </div>
        </div>
      </header>

      <main className={styles.authMain}>
        <div className={styles.authStack} data-auth-stack="signflow">
          <section className={styles.authPanel} aria-labelledby="login-title">
            <h1 id="login-title">Sign in to SignFlow</h1>
            <p className={styles.intro}>
              Welcome back. Choose a secure way to continue.
            </p>
            <Suspense fallback={<p role="status">Loading secure sign-in…</p>}>
              <LoginForm />
            </Suspense>
          </section>

          <div className={styles.authSupport}>
            <p>
              New to SignFlow?{" "}
              <Link href="/login?next=%2Fonboarding">Start a workspace</Link>
            </p>
            <p>
              <Link href="/opportunities">Browse live opportunities →</Link>
            </p>
            <p className={styles.securityNote}>
              Password-free access. Your sign-in link expires automatically.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
