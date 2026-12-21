import Link from "next/link";
import { Suspense } from "react";

import styles from "../login/login.module.css";

import { OnboardingForm } from "./onboarding-form";

export default function OnboardingPage() {
  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="onboarding-title">
        <p className={styles.eyebrow}>SignFlow</p>
        <h1 id="onboarding-title">Create your workspace</h1>
        <p className={styles.intro}>
          Add your sign shop, then SignFlow will load the first verified local
          opportunities.
        </p>
        <Suspense fallback={<p role="status">Loading workspace setup…</p>}>
          <OnboardingForm />
        </Suspense>
        <p className={styles.authFootnote}>
          <Link href="/opportunities">Not now — browse opportunities</Link>
        </p>
      </section>
    </main>
  );
}
