"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import styles from "../login/login.module.css";
import { createWorkspace } from "../../src/lib/onboarding/onboarding-client";

export function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);
    const result = await createWorkspace({
      name: String(formData.get("companyName") ?? ""),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      next: searchParams.get("next"),
    });
    if (!result.ok) {
      setIsSubmitting(false);
      setError(result.message);
      return;
    }
    router.replace(result.destination);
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
        {isSubmitting ? "Creating workspace…" : "Create and find opportunities"}
      </button>
    </form>
  );
}
