"use client";

import { useEffect, useState } from "react";
import type { LocalSignCodesResult } from "../../../../../src/lib/sign-codes";
import styles from "./local-sign-codes-card.module.css";

type ArchiveResponse = Readonly<{
  codes: LocalSignCodesResult | null;
  availability?: string;
  onlineCheck?: string;
}>;

function displayableCodes(result: ArchiveResponse): LocalSignCodesResult | null {
  return result.availability === "PUBLISHED" ||
    result.availability === "STATE_REFERENCE_FALLBACK" ||
    result.availability === "CURATED_REFERENCE_FALLBACK"
    ? (result.codes ?? null)
    : null;
}

export function LocalSignCodesCard({
  projectId,
  signId,
  signType,
  refreshToken,
  onRefresh,
}: Readonly<{
  projectId: string;
  signId: string;
  signType?: string | null;
  refreshToken: number;
  onRefresh: () => void;
}>) {
  const requestKey = `${projectId}:${signId}:${signType ?? ""}:${refreshToken}`;
  const [read, setRead] = useState<
    Readonly<{
      key: string;
      codes: LocalSignCodesResult | null;
      availability: string;
      onlineCheck: string | null;
      error: string | null;
    }>
  >({ key: "", codes: null, availability: "", onlineCheck: null, error: null });
  const [manualRefreshToken, setManualRefreshToken] = useState<number | null>(
    null,
  );

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ signId });
    if (signType) params.set("signType", signType);
    if (manualRefreshToken === refreshToken) params.set("refresh", "1");
    const readArchive = async (
      query: URLSearchParams,
    ): Promise<ArchiveResponse> => {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/local-sign-codes?${query}`,
        {
          signal: controller.signal,
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("ARCHIVE_READ_FAILED");
      return (await response.json()) as ArchiveResponse;
    };
    void (async () => {
      let result = await readArchive(params);
      if (result.onlineCheck === "CHECKING") {
        setRead({
          key: requestKey,
          codes: displayableCodes(result),
          availability: result.availability ?? "",
          onlineCheck: "CHECKING",
          error: null,
        });
        const statusParams = new URLSearchParams(params);
        statusParams.delete("refresh");
        statusParams.set("status", "1");
        for (let attempt = 0; attempt < 20; attempt += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 5_000));
          if (controller.signal.aborted) return;
          result = await readArchive(statusParams);
          if (displayableCodes(result)) {
            setRead({
              key: requestKey,
              codes: displayableCodes(result),
              availability: result.availability ?? "",
              onlineCheck: result.onlineCheck ?? null,
              error: null,
            });
          }
          if (result.onlineCheck !== "CHECKING") break;
        }
      }
      if (controller.signal.aborted) return;
      if (result.onlineCheck === "CHECKING") {
        setRead({
          key: requestKey,
          codes: displayableCodes(result),
          availability: result.availability ?? "",
          onlineCheck: null,
          error: "Local sign rule check is taking longer. Refresh to retry.",
        });
        return;
      }
      setRead({
        key: requestKey,
        codes: displayableCodes(result),
        availability: result.availability ?? "ARCHIVE_UNAVAILABLE",
        onlineCheck: result.onlineCheck ?? null,
        error: null,
      });
    })().catch(() => {
      if (controller.signal.aborted) return;
      setRead({
        key: requestKey,
        codes: null,
        availability: "",
        onlineCheck: null,
        error: "Archived sign rules could not be loaded. Refresh to retry.",
      });
    });
    return () => controller.abort();
  }, [
    manualRefreshToken,
    projectId,
    refreshToken,
    requestKey,
    signId,
    signType,
  ]);

  return (
    <LocalSignCodesCardView
      codes={read.key === requestKey ? read.codes : null}
      availability={read.key === requestKey ? read.availability : ""}
      onlineCheck={read.key === requestKey ? read.onlineCheck : null}
      loading={read.key !== requestKey}
      error={read.key === requestKey ? read.error : null}
      onRefresh={() => {
        setManualRefreshToken(refreshToken + 1);
        onRefresh();
      }}
    />
  );
}

/** Present only the server's published snapshot; this view contains no legal resolver. */
export function LocalSignCodesCardView({
  codes,
  availability,
  onlineCheck = null,
  loading,
  error,
  onRefresh,
}: Readonly<{
  codes: LocalSignCodesResult | null;
  availability: string;
  onlineCheck?: string | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}>) {
  const checking = onlineCheck === "CHECKING";
  return (
    <section
      className={styles.card}
      aria-labelledby="local-sign-codes-title"
      aria-busy={loading || checking}
      data-state-code={
        !loading && !checking && !error ? (codes?.stateCode ?? "") : ""
      }
    >
      <header className={styles.header}>
        <h2 id="local-sign-codes-title">Local Sign Codes</h2>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || checking}
        >
          {loading || checking ? "Refreshing…" : "Refresh"}
        </button>
      </header>
      {!checking && onlineCheck === "PENDING_REVIEW" ? (
        <p role="status">Official sources found; local limits await review.</p>
      ) : onlineCheck === "SOURCE_UNAVAILABLE" ||
        onlineCheck === "CHECK_UNAVAILABLE" ? (
        <p role="status">
          Latest local source check is unavailable. Try Refresh.
        </p>
      ) : onlineCheck === "NO_SOURCE_FOUND" ? (
        <p role="status">
          No official local source was found yet. Try Refresh.
        </p>
      ) : null}
      {availability === "CURATED_REFERENCE_FALLBACK" && codes ? (
        <p role="status">
          Dated reference shown until reviewed rules are archived.
        </p>
      ) : null}
      {checking && codes ? (
        <p role="status">Fetching the latest local sign rules…</p>
      ) : null}
      {error && codes ? <p role="status">{error}</p> : null}
      {loading || (checking && !codes) ? (
        <p role="status">
          {checking
            ? "Fetching the latest local sign rules…"
            : "Loading archived sign rules…"}
        </p>
      ) : error && !codes ? (
        <p role="alert">{error}</p>
      ) : !codes ? (
        <p role="status">
          {availability === "SIGN_LOCATION_REQUIRED"
            ? "Sign location required."
            : availability === "UNSUPPORTED_LOCATION"
              ? "No U.S. sign rules for this location."
              : "Reviewed sign rules are not yet archived for this location."}
        </p>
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
              Refresh reads the archived version.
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
