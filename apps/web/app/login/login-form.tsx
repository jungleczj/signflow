"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import {
  requestEmailMagicLink,
  readSafeLoginDestination,
  buildOAuthCallbackUrl,
} from "../../src/lib/auth/passwordless-login";
import { createBrowserSupabaseClient } from "../../src/lib/supabase/browser";
import styles from "./login.module.css";

const RESEND_DELAY_SECONDS = 60;

export function LoginForm() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(() =>
    searchParams.has("authError")
      ? searchParams.get("authError")?.startsWith("google")
        ? "Google sign-in could not be completed. Please try again."
        : "That sign-in link could not be completed. Please try again."
      : null,
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [pending, setPending] = useState<"GOOGLE" | "EMAIL" | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(
      () => setCountdown((seconds) => Math.max(0, seconds - 1)),
      1_000,
    );
    return () => window.clearTimeout(timer);
  }, [countdown]);

  function continueWithGoogle() {
    setError(null);
    setPending("GOOGLE");
    const start = new URL("/auth/google/start", window.location.origin);
    start.searchParams.set(
      "next",
      readSafeLoginDestination(searchParams.get("next")),
    );
    window.top!.location.href = start.toString();
  }

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (countdown > 0) return;
    setError(null);
    setPending("EMAIL");
    const formData = new FormData(event.currentTarget);
    const supabase = createBrowserSupabaseClient();
    const result = await requestEmailMagicLink(
      {
        email: String(formData.get("email") ?? ""),
        redirectTo: buildOAuthCallbackUrl(
          window.location.origin,
          searchParams.get("next"),
        ),
      },
      {
        signInWithOtp: (credentials) =>
          supabase.auth.signInWithOtp(credentials),
      },
    );
    setPending(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }

    setSentTo(result.email);
    setCountdown(RESEND_DELAY_SECONDS);
  }

  return (
    <div className={styles.authChoices}>
      <button
        className={styles.googleButton}
        disabled={!ready || pending !== null}
        onClick={continueWithGoogle}
        type="button"
      >
        <GoogleMark />
        {pending === "GOOGLE" ? "Opening Google…" : "Continue with Google"}
      </button>

      <div className={styles.divider} aria-hidden="true">
        <span>or</span>
      </div>

      <form className={styles.form} onSubmit={sendMagicLink}>
        <label className={styles.field}>
          <span>Email address</span>
          <input
            autoComplete="email"
            inputMode="email"
            name="email"
            placeholder="Enter your work email"
            required
            type="email"
          />
        </label>
        <button
          className={styles.submit}
          disabled={!ready || pending !== null || countdown > 0}
          type="submit"
        >
          {pending === "EMAIL"
            ? "Sending secure link…"
            : countdown > 0
              ? `Send again in ${countdown}s`
              : "Send secure sign-in link"}
          <ArrowIcon />
        </button>
      </form>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {sentTo ? (
        <p className={styles.notice} role="status">
          <strong>Check {sentTo}</strong>
          <span>Open the secure link to continue to SignFlow.</span>
          {countdown > 0 ? (
            <span>You can request another link in {countdown} seconds.</span>
          ) : (
            <span>You can request another link now.</span>
          )}
        </p>
      ) : null}
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" className={styles.arrowIcon} viewBox="0 0 16 16">
      <path
        d="m6 3 5 5-5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className={styles.googleMark} viewBox="0 0 18 18">
      <path
        d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.797 2.715v2.258h2.909c1.702-1.567 2.684-3.874 2.684-6.613Z"
        fill="#4285F4"
      />
      <path
        d="M9 18c2.43 0 4.467-.806 5.956-2.182l-2.909-2.258c-.806.54-1.835.859-3.047.859-2.344 0-4.328-1.585-5.037-3.714H.955v2.332A9 9 0 0 0 9 18Z"
        fill="#34A853"
      />
      <path
        d="M3.963 10.705A5.4 5.4 0 0 1 3.682 9c0-.592.102-1.167.281-1.705V4.963H.955A9 9 0 0 0 0 9c0 1.452.347 2.827.955 4.037l3.008-2.332Z"
        fill="#FBBC05"
      />
      <path
        d="M9 3.58c1.322 0 2.508.454 3.441 1.346l2.582-2.582C13.463.892 11.43 0 9 0A9 9 0 0 0 .955 4.963l3.008 2.332C4.672 5.166 6.656 3.58 9 3.58Z"
        fill="#EA4335"
      />
    </svg>
  );
}
