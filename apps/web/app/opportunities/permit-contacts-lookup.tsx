"use client";

import { useEffect, useRef, useState } from "react";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import type { lookupPermitContacts } from "../../src/lib/opportunities/permit-contact-service";
import type { PublicContactResult } from "./public-contact-lookup";
import { buildPermitContactRequest } from "./permit-contact-request";
import styles from "./discovery-workspace.module.css";

type Result = Awaited<
  ReturnType<typeof lookupPermitContacts>
>["results"][number];

export function PermitContactsLookup({
  records,
  onResult,
  onLoadingChange,
}: Readonly<{
  records: readonly OpportunityRecord[];
  onResult: (record: OpportunityRecord, result: PublicContactResult) => number;
  onLoadingChange: (loading: boolean) => void;
}>) {
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ records, onResult, onLoadingChange });
  useEffect(() => {
    latest.current = { records, onResult, onLoadingChange };
  }, [records, onResult, onLoadingChange]);
  // Contact results do not change this key, so receiving them cannot start a
  // request loop. A different page or changed source snapshot does re-check.
  const requestKey = JSON.stringify(
    records.map((record) => [
      record.id,
      record.organizationId,
      record.businessName,
      record.address,
      record.evidence.map((source) => [
        source.sourceKey,
        source.recordId,
        source.rawHash,
      ]),
    ]),
  );
  useEffect(() => {
    const snapshot = latest.current.records;
    const opportunities = buildPermitContactRequest(snapshot);
    setFailed(false);
    if (!opportunities.length) {
      latest.current.onLoadingChange(false);
      setMessage(
        snapshot.some((record) => record.contactEvidence?.length)
          ? "Public permit contacts are shown with their source roles. They are not verified buyers."
          : "No supported linked permit contact records in this view.",
      );
      return;
    }
    const controller = new AbortController();
    let active = true;
    latest.current.onLoadingChange(true);
    setMessage(
      "Checking applicant and contractor contacts from the linked permits…",
    );
    async function load() {
      try {
        const response = await fetch("/api/permit-contacts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ opportunities }),
          signal: controller.signal,
          cache: "no-store",
        });
        const body = (await response.json()) as { results?: readonly Result[] };
        if (!response.ok || !Array.isArray(body.results))
          throw new Error("PERMIT_CONTACTS_FAILED");
        if (!active || controller.signal.aborted) return;
        let accepted = 0,
          partial = false;
        for (const result of body.results as readonly Result[]) {
          const record = snapshot.find(
            (item) => item.id === result.opportunityId,
          );
          const requested = opportunities.find(
            (item) => item.id === result.opportunityId,
          );
          if (
            !record ||
            !requested ||
            !Array.isArray(result.contacts) ||
            !Array.isArray(result.contactEvidence)
          )
            continue;
          partial ||= result.state === "SOURCE_UNAVAILABLE";
          accepted += latest.current.onResult(record, {
            contacts: result.contacts,
            contactEvidence: result.contactEvidence,
            sourceKeys:
              result.state === "SOURCE_UNAVAILABLE"
                ? result.contactEvidence.map((item) => item.sourceKey)
                : requested.evidence.map((item) => item.sourceKey),
          });
        }
        setFailed(partial);
        setMessage(
          partial
            ? "Some permit contact details could not be checked. Available contacts are shown."
            : accepted
              ? "Public permit contacts loaded. Applicants and contractors are not verified buyers."
              : "The linked public records did not provide contact details. Missing phones and emails are not guessed.",
        );
      } catch {
        if (active && !controller.signal.aborted) {
          setFailed(true);
          setMessage(
            "Permit contact details could not be loaded. Existing contacts have been kept.",
          );
        }
      } finally {
        if (active) latest.current.onLoadingChange(false);
      }
    }
    void load();
    return () => {
      active = false;
      controller.abort();
      latest.current.onLoadingChange(false);
    };
  }, [requestKey, attempt]);
  return (
    <div className={styles.checkedAt} aria-label="Public permit contacts">
      <span role="status">{message}</span>
      {failed ? (
        <button
          className="button secondary"
          type="button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Retry contact lookup
        </button>
      ) : null}
    </div>
  );
}
