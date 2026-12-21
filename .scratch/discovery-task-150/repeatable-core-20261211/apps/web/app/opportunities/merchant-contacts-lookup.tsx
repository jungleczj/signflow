"use client";
import { useEffect, useRef, useState } from "react";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import type { MerchantContactResult } from "../../src/lib/opportunities/merchant-contact-types";
import type { PublicContactResult } from "./public-contact-lookup";
import {
  completedContactSourceKeys,
  researchMerchantContacts,
} from "./merchant-contact-request";
import styles from "./contacts-panel.module.css";

const labels: Record<MerchantContactResult["state"], string> = {
  RELEVANT_PERSON: "Relevant person found · purchase authority unconfirmed",
  BUSINESS_CHANNEL: "Business contact only · ask for the signage buyer",
  WEBSITE_ONLY: "Website candidate · no reachable person found",
  IDENTITY_UNKNOWN: "Merchant identity not established",
  AMBIGUOUS: "Multiple possible merchants · needs review",
  NO_PUBLIC_MATCH: "No matching merchant in the public directory",
  SOURCE_UNAVAILABLE: "Source unavailable · not a no-match",
  ROBOTS_DENIED: "Website does not permit automated reading",
};
export type MerchantContactsLookupProps = Readonly<{
  records: readonly OpportunityRecord[];
  visibleRecords: readonly OpportunityRecord[];
  hidden: boolean;
  onResult: (record: OpportunityRecord, result: PublicContactResult) => number;
  onOpenOpportunity: (id: string) => void;
}>;

export function MerchantContactsLookup({
  records,
  visibleRecords,
  hidden,
  onResult,
  onOpenOpportunity,
  directory = false,
}: MerchantContactsLookupProps & { directory?: boolean }) {
  const latest = useRef({ records, onResult });
  latest.current = { records, onResult };
  const [results, setResults] = useState<
    ReadonlyMap<string, MerchantContactResult>
  >(new Map());
  const [checked, setChecked] = useState(0);
  const [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const previousKey = useRef("");
  const requestKey = JSON.stringify([
    directory,
    records.map((record) => [
      record.id,
      record.organizationId,
      record.businessName,
      record.address,
      record.evidence.map((e) => [e.sourceKey, e.recordId, e.rawHash]),
    ]),
  ]);
  useEffect(() => {
    const snapshot = latest.current.records;
    const controller = new AbortController();
    let active = true;
    if (previousKey.current !== requestKey) setResults(new Map());
    previousKey.current = requestKey;
    setPending(false);
    setRunning(Boolean(snapshot.length));
    void researchMerchantContacts(snapshot, {
      signal: controller.signal,
      maxPendingPolls: directory ? 66 : undefined,
      request: async (opportunities, signal) => {
        const response = await fetch(
          directory
            ? "/api/merchant-directory-contacts"
            : "/api/merchant-contacts",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            cache: "no-store",
            signal,
            body: JSON.stringify({ opportunities }),
          },
        );
        if (!response.ok) throw new Error("MERCHANT_CONTACTS_UNAVAILABLE");
        return response.json();
      },
      onProgress: (count) => {
        if (active) setChecked(count);
      },
      onPending: () => {
        if (active) setPending(true);
      },
      onResult: (record, result) => {
        if (!active) return;
        setPending(false);
        setResults((current) => {
          const previous = current.get(record.id);
          const failed =
            result.state === "SOURCE_UNAVAILABLE" ||
            result.state === "ROBOTS_DENIED";
          return new Map(current).set(
            record.id,
            previous && failed
              ? {
                  ...result,
                  contacts: previous.contacts,
                  contactEvidence: previous.contactEvidence,
                  merchantName: result.merchantName ?? previous.merchantName,
                  website: result.website ?? previous.website,
                }
              : result,
          );
        });
        // Keep previous factual contacts on a read failure; refresh only these
        // two merchant sources when research has a conclusive source result.
        latest.current.onResult(record, {
          contacts: result.contacts,
          contactEvidence: result.contactEvidence,
          sourceKeys: completedContactSourceKeys(
            result,
            directory
              ? [
                  "merchant.overture",
                  "merchant.alltheplaces",
                  "merchant.tdlr_tabs",
                  "merchant.official_website",
                ]
              : ["merchant.osm", "merchant.official_website"],
          ),
        });
      },
    })
      .catch(() => {})
      .finally(() => {
        if (active) setRunning(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [requestKey, attempt, directory]);
  const failures = [...results.values()].filter(
    (result) => result.state === "SOURCE_UNAVAILABLE",
  ).length;
  const found = [...results.values()].flatMap((result) => result.contacts);
  return (
    <section
      className={styles.research}
      hidden={hidden}
      aria-label={
        directory
          ? "Additional public directory contact matching"
          : "Automatic buyer contact matching"
      }
    >
      <div className={styles.researchHeader}>
        <div>
          <strong>
            {directory
              ? "Additional business contacts"
              : "Buyer contact matching"}
          </strong>
          <p role="status">
            {pending
              ? running
                ? "Preparing public directories · checking automatically…"
                : "Public directories are still preparing · existing contacts kept"
              : running
                ? "Finding merchants, websites and relevant people…"
                : "Public-source research checked"}{" "}
            · {checked}/{records.length} opportunities
          </p>
          <p>
            {
              found.filter(
                (contact) =>
                  contact.contactKind === "PERSON" &&
                  (contact.phone || contact.email),
              ).length
            }{" "}
            reachable people ·{" "}
            {
              found.filter(
                (contact) =>
                  contact.contactKind === "BUSINESS_CHANNEL" &&
                  (contact.phone ||
                    contact.email ||
                    contact.socialLinks?.length),
              ).length
            }{" "}
            business channels · {failures} unavailable checks
          </p>
          {!running && checked < records.length && failures > 0 ? (
            <p>
              Remaining opportunities wait for source recovery. Failed results
              are cached for up to 30 seconds.
            </p>
          ) : null}
        </div>
        {!running && (failures > 0 || pending) ? (
          <button
            type="button"
            className="button secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {pending ? "Check directories again" : "Retry unavailable sources"}
          </button>
        ) : null}
      </div>
      <details>
        <summary>Matching details for this page</summary>
        <ul className={styles.matchList}>
          {visibleRecords.map((record) => {
            const result = results.get(record.id);
            return (
              <li
                key={record.id}
                data-merchant-state={result?.state ?? "QUEUED"}
              >
                <button
                  type="button"
                  className={styles.openOpportunity}
                  onClick={() => onOpenOpportunity(record.id)}
                >
                  {result?.merchantName ?? record.businessName}
                </button>
                <span>
                  {result
                    ? labels[result.state]
                    : pending
                      ? "Waiting for public directories"
                      : running
                        ? "Queued for automatic matching"
                        : "Not checked"}
                </span>
              </li>
            );
          })}
        </ul>
      </details>
      <p className={styles.note}>
        Company numbers are routing contacts. A public role does not confirm who
        is buying this sign.{" "}
        {directory ? (
          <>
            <a
              href="https://docs.overturemaps.org/attribution/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Overture Maps and original providers
            </a>{" "}
            ·{" "}
            <a
              href="https://www.alltheplaces.xyz/"
              target="_blank"
              rel="noopener noreferrer"
            >
              AllThePlaces contributors
            </a>
          </>
        ) : (
          <>
            <a
              href="https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances"
              target="_blank"
              rel="noopener noreferrer"
            >
              Directory source
            </a>{" "}
            ·{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
            >
              © OpenStreetMap contributors · ODbL
            </a>
          </>
        )}
      </p>
    </section>
  );
}
