"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import styles from "./discovery-workspace.module.css";

export type PublicContactResult = Readonly<{
  contacts: readonly OpportunityContactCandidate[];
  contactEvidence: readonly OpportunityContactCandidate["provenance"][];
  sourceKeys?: readonly string[];
}>;

export function eligibleOfficeLookups(
  records: readonly OpportunityRecord[],
): readonly OpportunityRecord[] {
  return records.filter(
    (record) =>
      /\b(?:clinic|dental|dentist|medical|healthcare|health center|pharmacy|therapy|pediatrics|optometry)\b/i.test(
        record.businessName,
      ) &&
      !/^(?:Business opportunity|Commercial project|Sign opportunity|Occupancy opportunity)\b/i.test(
        record.businessName,
      ) &&
      /^\d+[A-Za-z]?(?:-\d+)?\s+.+,\s*[^,]+,\s*[A-Za-z]{2}\s+\d{5}(?:-\d{4})?$/.test(
        record.address,
      ) &&
      record.evidence.length > 0,
  );
}

export function PublicContactLookup({
  records,
  onResult,
}: Readonly<{
  records: readonly OpportunityRecord[];
  onResult: (record: OpportunityRecord, result: PublicContactResult) => number;
}>) {
  const [states, setStates] = useState<Record<string, string>>({});
  const requests = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const controller of active.values()) controller.abort();
    };
  }, []);
  async function lookup(record: OpportunityRecord) {
    if (requests.current.has(record.id)) return;
    const controller = new AbortController();
    requests.current.set(record.id, controller);
    setStates((current) => ({
      ...current,
      [record.id]: "Checking public directory…",
    }));
    try {
      const response = await fetch("/api/public-business-contacts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          opportunityId: record.id,
          organizationId: record.organizationId,
          businessName: record.businessName,
          address: record.address,
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      const result = (await response.json()) as Partial<PublicContactResult> & {
        state?: string;
        traceId?: string;
      };
      if (
        !response.ok ||
        !Array.isArray(result.contacts) ||
        !Array.isArray(result.contactEvidence)
      )
        throw new Error("DIRECTORY_UNAVAILABLE");
      if (controller.signal.aborted) return;
      const count = onResult(record, {
        contacts: result.contacts,
        contactEvidence: result.contactEvidence,
      });
      setStates((current) => ({
        ...current,
        [record.id]: count
          ? "Public office phone found · unverified"
          : "No exact business/address match with a public phone",
      }));
    } catch {
      if (!controller.signal.aborted)
        setStates((current) => ({
          ...current,
          [record.id]: "Directory unavailable. Try again later.",
        }));
    } finally {
      requests.current.delete(record.id);
    }
  }
  const eligible = eligibleOfficeLookups(records);
  return (
    <section
      className={styles.publicLookup}
      aria-label="Free public business contacts"
    >
      <h3>Additional healthcare office lookup</h3>
      <p>
        CMS NPPES covers healthcare organizations only. It may provide a public
        office phone, not an email. An office contact is not verified as a
        decision-maker.
      </p>
      {eligible.length ? (
        <ul>
          {eligible.map((record) => (
            <li key={record.id}>
              <div>
                <strong>{record.businessName}</strong>
                <small role="status">
                  {states[record.id] ||
                    "Exact business name and address required"}
                </small>
              </div>
              <button
                type="button"
                className="button secondary"
                disabled={states[record.id] === "Checking public directory…"}
                onClick={() => void lookup(record)}
              >
                Find contacts
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          No named healthcare businesses with complete addresses in this view.
          Permit applicants and contractors are checked separately above.
        </p>
      )}
    </section>
  );
}
