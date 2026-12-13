"use client";

import { phoneLabel } from "./phone-label";
import { ContactPhone } from "./contact-phone";
import * as React from "react";

import {
  readSocialLinks,
  type OpportunityContactCandidate,
} from "../../src/lib/opportunities/contact-read-model";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

import styles from "./contacts-panel.module.css";

export type ContactsPanelProps = Readonly<{
  contacts: readonly OpportunityContactCandidate[];
  relatedContacts?: readonly OpportunityContactCandidate[];
  opportunities: readonly OpportunityRecord[];
  selectedIds: ReadonlySet<string>;
  onSelectionChange: (id: string, checked: boolean) => void;
  onOpenOpportunity: (id: string) => void;
  loading: boolean;
  publicLookupAvailable?: boolean;
}>;

const statusLabels = {
  SOURCE_PROVIDED: "Source provided",
  UNVERIFIED: "Unverified",
  SUPPRESSED: "Do not contact",
} as const;
const socialLabels = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  LINKEDIN: "LinkedIn",
  WHATSAPP: "WhatsApp",
  YOUTUBE: "YouTube",
  TIKTOK: "TikTok",
  X: "X",
} as const;

function sourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function websiteUrl(value: string | undefined): string | null {
  if (!value || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
  const safe = sourceUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  return url.protocol === "https:" &&
    !url.port &&
    /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(url.hostname) &&
    !/(?:^|\.)(?:localhost|local|localdomain|internal|lan|home|corp|test)$/i.test(
      url.hostname,
    )
    ? url.href
    : null;
}

function isProjectContact(contact: OpportunityContactCandidate): boolean {
  return [
    "austin.sign_banner_permits",
    "austin.construction_permits.commercial",
  ].includes(contact.provenance.sourceKey);
}

function contactRank(contact: OpportunityContactCandidate): number {
  if (
    [
      "merchant.osm",
      "merchant.official_website",
      "merchant.overture",
      "merchant.alltheplaces",
    ].includes(contact.provenance.sourceKey)
  ) {
    if (contact.contactKind === "PERSON") return 0;
    if (contact.contactKind === "BUSINESS_CHANNEL") return 1;
  }
  return isProjectContact(contact) ? 3 : 2;
}

function observedTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not provided";
  return (
    <time dateTime={value}>
      {date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "UTC",
      })}{" "}
      UTC
    </time>
  );
}

function contactInitials(name: string | null): string {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (!words.length) return "?";
  return (
    words[0][0] + (words.length > 1 ? words.at(-1)![0] : "")
  ).toLocaleUpperCase("en-US");
}

export function ContactsPanel({
  contacts,
  relatedContacts = [],
  opportunities,
  selectedIds,
  onSelectionChange,
  onOpenOpportunity,
  loading,
  publicLookupAvailable = false,
}: ContactsPanelProps) {
  const matchContacts = [...contacts, ...relatedContacts];
  const orderedContacts = [...contacts].sort(
    (left, right) => contactRank(left) - contactRank(right),
  );
  const selectable = orderedContacts.filter(
    (contact) => contact.status !== "SUPPRESSED",
  );
  const selectedCount = selectable.filter((contact) =>
    selectedIds.has(contact.id),
  ).length;
  const allSelected =
    selectable.length > 0 && selectedCount === selectable.length;
  const businessCount = opportunities.length;

  return (
    <section className={styles.panel} aria-label="Contacts" aria-busy={loading}>
      <header className={styles.header}>
        <div>
          <h2>Contacts</h2>
          <p>
            {contacts.length} {contacts.length === 1 ? "contact" : "contacts"} ·{" "}
            {businessCount} business{" "}
            {businessCount === 1 ? "opportunity" : "opportunities"}
          </p>
        </div>
        <span className={styles.selectionCount} role="status">
          {loading ? "Loading contacts…" : `${selectedCount} selected`}
        </span>
      </header>

      {!contacts.length ? (
        <div className={styles.empty} role="status">
          <h3>
            {loading
              ? "Loading contacts…"
              : publicLookupAvailable
                ? "No sourced contacts yet"
                : "Contact discovery is not connected"}
          </h3>
          <p>
            {businessCount} business{" "}
            {businessCount === 1 ? "opportunity is" : "opportunities are"}{" "}
            available.
          </p>
          <p>
            Contact names, roles, email addresses and phone numbers appear only
            when provided by an authorized source.
          </p>
        </div>
      ) : (
        <>
          <div
            className={styles.tableScroll}
            role="region"
            aria-label="Contacts table; scroll to see all columns"
            tabIndex={0}
          >
            <table className={styles.table}>
              <caption className={styles.srOnly}>
                Contacts with source records and contact status
              </caption>
              <thead>
                <tr>
                  <th className={styles.selectCell} scope="col">
                    <input
                      type="checkbox"
                      aria-label="Select all contacts in this view"
                      checked={allSelected}
                      disabled={loading || !selectable.length}
                      ref={(element) => {
                        if (element)
                          element.indeterminate =
                            selectedCount > 0 && !allSelected;
                      }}
                      onChange={(event) => {
                        if (loading) return;
                        const checked = event.target.checked;
                        selectable.forEach((contact) => {
                          if (selectedIds.has(contact.id) !== checked)
                            onSelectionChange(contact.id, checked);
                        });
                      }}
                    />
                  </th>
                  {[
                    "Name",
                    "Company",
                    "Role",
                    "Email",
                    "Phone",
                    "Source",
                    "Status",
                  ].map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orderedContacts.map((contact) => {
                  const suppressed = contact.status === "SUPPRESSED";
                  const socialLinks =
                    readSocialLinks(contact.socialLinks) ?? [];
                  const url = sourceUrl(contact.provenance.url);
                  const company = contact.merchantName ?? contact.businessName;
                  const name =
                    contact.name ||
                    (contact.referenceOnly
                      ? phoneLabel(contact)
                      : contact.contactKind === "BUSINESS_CHANNEL"
                        ? "Business contact"
                        : "Name not provided");
                  const website = websiteUrl(contact.website);
                  const license = contact.provenance.licenseUrl
                    ? sourceUrl(contact.provenance.licenseUrl)
                    : null;
                  return (
                    <tr
                      key={contact.id}
                      data-contact-row={contact.id}
                      data-selected={
                        !suppressed && selectedIds.has(contact.id)
                          ? "true"
                          : undefined
                      }
                    >
                      <td className={styles.selectCell}>
                        <input
                          type="checkbox"
                          data-contact-id={contact.id}
                          aria-label={`Select ${contact.name || (contact.contactKind === "BUSINESS_CHANNEL" ? "Business contact" : "contact")} at ${company}`}
                          title={
                            suppressed
                              ? "This contact cannot be selected: do not contact."
                              : undefined
                          }
                          checked={!suppressed && selectedIds.has(contact.id)}
                          disabled={loading || suppressed}
                          onChange={(event) => {
                            if (!loading && !suppressed)
                              onSelectionChange(
                                contact.id,
                                event.target.checked,
                              );
                          }}
                        />
                      </td>
                      <td>
                        <details className={styles.details}>
                          <summary>
                            <span className={styles.identity}>
                              <span
                                className={styles.avatar}
                                data-contact-avatar={contact.id}
                                aria-hidden="true"
                              >
                                {contactInitials(contact.name)}
                              </span>
                              <span className={styles.nameBlock}>
                                <strong>{name}</strong>
                                <small>
                                  {contact.role || "Role not provided"}
                                </small>
                              </span>
                            </span>
                            <span className={styles.detailsHint}>Details</span>
                          </summary>
                          <div className={styles.detailBody}>
                            <dl>
                              <dt>Address</dt>
                              <dd>{contact.address || "Not provided"}</dd>
                              {website && (
                                <>
                                  <dt>Website candidate</dt>
                                  <dd>
                                    <a
                                      href={website}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Website candidate for ${company} (opens in a new tab)`}
                                    >
                                      {website}
                                    </a>
                                    <span className={styles.address}>
                                      Confirm this business and location.
                                    </span>
                                  </dd>
                                </>
                              )}
                              {contact.purchasingAuthority ===
                                "UNCONFIRMED" && (
                                <>
                                  <dt>Purchasing authority</dt>
                                  <dd>Unconfirmed for this purchase.</dd>
                                </>
                              )}
                              <dt>Source record</dt>
                              <dd>{contact.provenance.recordId}</dd>
                              <dt>Observed</dt>
                              <dd>
                                {observedTime(contact.provenance.observedAt)}
                              </dd>
                              {license && (
                                <>
                                  <dt>License URL</dt>
                                  <dd>
                                    <a
                                      href={license}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      {license}
                                    </a>
                                  </dd>
                                </>
                              )}
                              {contact.provenance.attribution && (
                                <>
                                  <dt>Attribution</dt>
                                  <dd>{contact.provenance.attribution}</dd>
                                </>
                              )}
                              <dt>License</dt>
                              <dd>
                                {contact.provenance.license === "PUBLIC_DOMAIN"
                                  ? "Public domain"
                                  : "Approved"}
                              </dd>
                            </dl>
                            <button
                              type="button"
                              className={styles.openOpportunity}
                              data-open-opportunity={contact.opportunityId}
                              onClick={() =>
                                onOpenOpportunity(contact.opportunityId)
                              }
                            >
                              View opportunity
                            </button>
                          </div>
                        </details>
                      </td>
                      <td>
                        <strong className={styles.company}>{company}</strong>
                        <span className={styles.address}>
                          {contact.address || "Address not provided"}
                        </span>
                        {socialLinks.length > 0 && (
                          <div
                            className={styles.socialLinks}
                            aria-label={`Social channels for ${company}`}
                          >
                            {socialLinks.map((link) =>
                              suppressed ? (
                                <span key={link.url}>
                                  {socialLabels[link.platform]}
                                </span>
                              ) : (
                                <a
                                  key={link.url}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`${socialLabels[link.platform]} business channel for ${company} (opens in a new tab)`}
                                >
                                  {socialLabels[link.platform]}
                                </a>
                              ),
                            )}
                            <span className={styles.address}>
                              Business channel · buyer unconfirmed
                            </span>
                          </div>
                        )}
                      </td>
                      <td>
                        {contact.role || (
                          <span className={styles.missing}>Not provided</span>
                        )}
                        {isProjectContact(contact) && (
                          <span className={styles.address}>
                            Project contact · buyer unconfirmed
                          </span>
                        )}
                      </td>
                      <td>
                        {contact.email || (
                          <span className={styles.missing}>Not provided</span>
                        )}
                      </td>
                      <td>
                        {contact.phone && !suppressed ? (
                          <>
                            <ContactPhone
                              contact={contact}
                              contacts={matchContacts}
                            />
                            <span className={styles.address}>
                              {phoneLabel(contact)}
                              {contact.referenceOnly
                                ? " · Buyer unconfirmed"
                                : ""}
                            </span>
                          </>
                        ) : (
                          <span className={styles.missing}>Not provided</span>
                        )}
                      </td>
                      <td>
                        {url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Source record for ${company} (opens in a new tab)`}
                          >
                            {contact.provenance.sourceKey}
                          </a>
                        ) : (
                          <span className={styles.missing}>
                            Source unavailable
                          </span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`${styles.status} ${suppressed ? styles.suppressed : ""}`}
                        >
                          {contact.status === "SOURCE_PROVIDED" &&
                          contact.verification?.ruleVersion ===
                            "contact-multisource-v2"
                            ? "Identity & contact cross-checked"
                            : contact.referenceOnly
                              ? "Reference only"
                              : statusLabels[contact.status]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={styles.note}>
            Check each contact’s verification status. Purchase authority and
            reachability may still be unconfirmed. “Do not contact” records
            cannot be selected.
          </p>
        </>
      )}
    </section>
  );
}
