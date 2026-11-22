"use client";

import { resolveLocalSignCodes } from "../../../../../src/lib/sign-codes";
import type { ProposalSite } from "./proposal-context";
import styles from "./local-sign-codes-card.module.css";

export function LocalSignCodesCard({
  location,
  signType,
  loading,
  error,
  onRefresh,
}: Readonly<{
  location: ProposalSite | null;
  signType?: string | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}>) {
  const codes = resolveLocalSignCodes({
    ...(location ?? { state: null }),
    signType,
  });
  const unavailable = loading || Boolean(error);
  return (
    <section
      className={styles.card}
      aria-labelledby="local-sign-codes-title"
      aria-busy={loading}
      data-state-code={unavailable ? "" : (codes.stateCode ?? "")}
    >
      <header className={styles.header}>
        <h2 id="local-sign-codes-title">Local Sign Codes</h2>
        <button type="button" onClick={onRefresh} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>
      {loading ? (
        <p role="status">Loading this Sign’s project location…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <p className={styles.location}>{codes.jurisdictionText}</p>
          <p className={styles.scope}>{codes.summary.applicability}</p>
          <div className={styles.stats}>
            {[
              { label: "Max area", metric: codes.summary.maxArea },
              { label: "Permit", metric: codes.summary.permit },
              { label: "Height limit", metric: codes.summary.height },
            ].map(({ label, metric }) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{metric.value}</strong>
                <small>{metric.condition}</small>
              </div>
            ))}
          </div>
          <details className={styles.ruleDetails}>
            <summary>Rules &amp; official sources</summary>
            <ul className={styles.guidance}>
              {codes.guidance.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {codes.sources.length ? (
              <nav
                className={styles.sources}
                aria-label="Official sign code sources"
              >
                {codes.sources.map((source) => (
                  <a
                    key={source.url}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.title} ↗
                  </a>
                ))}
              </nav>
            ) : null}
            <p className={styles.note}>
              {codes.reviewedAt
                ? `Reference reviewed ${codes.reviewedAt}. `
                : ""}
              Refresh matches the project location; it does not verify new
              legislation.
            </p>
            {codes.limitations.map((item) => (
              <p className={styles.note} key={item}>
                {item}
              </p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
