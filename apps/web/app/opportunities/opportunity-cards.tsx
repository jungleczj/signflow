import * as React from "react";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { readOpportunityContacts } from "../../src/lib/opportunities/contact-read-model";
import {
  archiveIdentityLabel,
  archiveSupplierLabel,
  type DiscoveryArchiveOpportunity,
} from "../../src/lib/opportunities/discovery-archive-model";
import styles from "./discovery-workspace.module.css";

export function OpportunityCards({
  records,
  selectedId,
  savedIds,
  onSelect,
  onSave,
}: Readonly<{
  records: readonly OpportunityRecord[];
  selectedId?: string;
  savedIds: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onSave: (id: string) => void;
}>) {
  return (
    <section className={styles.cards} aria-label="Opportunity results">
      {records.length ? (
        records.map((record) => {
          const contacts = readOpportunityContacts([record]).filter(
            (contact) => contact.status !== "SUPPRESSED",
          );
          const date = new Date(record.signalDate);
          const archive =
            "discovery" in record
              ? (record as DiscoveryArchiveOpportunity).discovery
              : null;
          return (
            <article
              className={`${styles.card} ${record.id === selectedId ? styles.selectedCard : ""}`}
              key={record.id}
              data-opportunity-card={record.id}
            >
              <div className={styles.cardTop}>
                <span className={styles.signal}>{record.signal}</span>
                <button
                  type="button"
                  className={styles.save}
                  aria-label={`${savedIds.has(record.id) ? "Unsave" : "Save"} ${record.businessName} for this visit`}
                  aria-pressed={savedIds.has(record.id)}
                  onClick={() => onSave(record.id)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill={savedIds.has(record.id) ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                  >
                    <path d="M6 3h12v18l-6-4-6 4Z" />
                  </svg>
                </button>
              </div>
              <button
                type="button"
                className={`opportunity-row ${styles.cardSelect}`}
                aria-label={`${record.businessName} opportunity`}
                aria-pressed={record.id === selectedId}
                onClick={() => onSelect(record.id)}
              >
                <span className={styles.cardTitle}>
                  <strong>{record.businessName}</strong>
                  <span
                    className={styles.score}
                    aria-label={`Signal score ${record.score ?? "unavailable"}`}
                  >
                    {record.score ?? "—"}
                  </span>
                </span>
                <span className={styles.cardAddress}>⌖ {record.address}</span>
                <span className={styles.reason}>
                  {archive
                    ? `${archive.plannedUse}. ${archiveIdentityLabel(archive.identityStatus)}; ${archiveSupplierLabel(archive.supplierSelection)}.`
                    : `A public ${record.signal.toLowerCase()} record indicates potential signage work. Supplier selection is unconfirmed.`}
                </span>
                <span className={styles.cardTiming}>
                  <span>
                    {Number.isFinite(date.getTime())
                      ? `Signal ${date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`
                      : "Signal date unavailable"}
                  </span>
                  <span>
                    {record.sourceCount}{" "}
                    {record.sourceCount === 1 ? "source" : "sources"}
                  </span>
                </span>
                <span className={styles.cardBottom}>
                  <span>
                    {contacts.length
                      ? `${contacts.length} sourced ${contacts.length === 1 ? "contact" : "contacts"}`
                      : "Contact not yet found"}
                  </span>
                  <span className={styles.detailsLink}>View details →</span>
                </span>
              </button>
            </article>
          );
        })
      ) : (
        <div className={styles.emptyCards} role="status">
          <h2>No matching opportunities</h2>
          <p>Clear a filter or search a different business name.</p>
        </div>
      )}
    </section>
  );
}
