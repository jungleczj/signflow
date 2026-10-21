"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import styles from "../login/login.module.css";
import { readSafeLoginDestination } from "../../src/lib/auth/passwordless-login";
import { onboardingFailureMessage } from "../../src/lib/onboarding/onboarding-client";

export function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);
    const response = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        name: String(formData.get("companyName") ?? ""),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        code?: string;
      } | null;
      setIsSubmitting(false);
      setError(onboardingFailureMessage(response.status, body?.code));
      return;
    }
    const sync = await fetch("/api/sources/sync", {
      method: "POST",
      credentials: "same-origin",
    });
    if (!sync.ok) {
      setIsSubmitting(false);
      setError(
        "Workspace created, but the first source sync needs to be retried.",
      );
      return;
    }
    router.replace(readSafeLoginDestination(searchParams.get("next")));
    router.refresh();
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.field}>
        <span>Sign shop name</span>
        <input autoComplete="organization" name="companyName" required />
      </label>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button className={styles.submit} disabled={isSubmitting} type="submit">
        {isSubmitting
          ? "Finding opportunities…"
          : "Create and find opportunities"}
      </button>
    </form>
  );
}
