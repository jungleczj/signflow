"use client";
import { phoneLabel } from "./phone-label";
import { ContactPhone } from "./contact-phone";
import * as React from "react";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { opportunitySourceNotice } from "../../src/lib/opportunities/source-attribution";
import { readDiscoveryContacts } from "../../src/lib/opportunities/contact-read-model";
import {
  archiveIdentityLabel,
  archiveSignLabel,
  archiveSupplierLabel,
  type DiscoveryArchiveOpportunity,
} from "../../src/lib/opportunities/discovery-archive-model";
import styles from "./discovery-details.module.css";

export function discoveryAssessment(record: OpportunityRecord) {
  const sign =
    /sign permit/i.test(record.signal) ||
    record.evidence.some(
      (item) => item.sourceKey === "austin.sign_banner_permits",
    );
  return {
    stage: sign ? "Supplier may be involved" : "Needs verification",
    reason: sign
      ? "A sign permit supports a signage need, but does not prove the business is still choosing a supplier. Verify availability before reaching out."
      : "A storefront or tenant improvement may create a signage need. Confirm the business, opening plan and supplier decision before reaching out.",
  };
}
function date(value: string | null | undefined) {
  const parsed = value ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime())
    ? parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Not provided";
}
function evidenceValue(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "Not provided";
}
function publicBusinessUrl(value: unknown): string | null {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f\\]/.test(value))
    return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname) &&
      !/(?:^|\.)(?:localhost|local|internal|lan)$/i.test(url.hostname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function DiscoveryDetails({
  record,
  saved,
  onSave,
  projectAction,
}: Readonly<{
  record: OpportunityRecord;
  saved: boolean;
  onSave: () => void;
  projectAction?: React.ReactNode;
}>) {
  const [tab, setTab] = React.useState<"overview" | "contact" | "evidence">(
    "overview",
  );
  const contacts = readDiscoveryContacts([record]);
  const archive =
    "discovery" in record
      ? (record as DiscoveryArchiveOpportunity).discovery
      : null;
  const facts = archive?.facts;
  const websiteUrl = publicBusinessUrl(facts?.websiteUrl);
  const openingSourceUrl = publicBusinessUrl(facts?.expectedOpeningSourceUrl);
  const reportedOpening =
    openingSourceUrl && facts?.expectedOpeningText
      ? `Reported: ${facts.expectedOpeningText}`
      : null;
  const locality =
    facts?.city && facts.stateCode
      ? `${facts.city}, ${facts.stateCode}${facts.postalCode ? ` ${facts.postalCode}` : ""}`
      : null;
  const contact = [...contacts]
    .filter((item) => item.status !== "SUPPRESSED")
    .sort((left, right) => {
      const priority = (item: typeof left) =>
        item.referenceOnly
          ? 4
          : item.contactKind === "PERSON" && (item.phone || item.email)
            ? 0
            : item.contactKind === "BUSINESS_CHANNEL"
              ? 1
              : item.contactKind === "PERSON"
                ? 2
                : 3;
      return priority(left) - priority(right);
    })[0];
  const assessment = discoveryAssessment(record);
  const latest =
    [...record.evidence].sort(
      (a, b) =>
        Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""),
    )[0] ?? record.evidence[0];
  const tabs = [
    ["overview", "Overview"],
    ["contact", "Contact & email"],
    ["evidence", "Evidence"],
  ] as const;
  const contactCard = contact ? (
    <div className={styles.contactCard}>
      <span className={styles.avatar}>
        {contact.name
          ?.split(/\s+/)
          .map((part) => part[0])
          .slice(0, 2)
          .join("") || "?"}
      </span>
      <div>
        <strong>
          {contact.name ??
            (contact.referenceOnly
              ? phoneLabel(contact)
              : contact.contactKind === "BUSINESS_CHANNEL"
                ? "Business contact"
                : "Name not provided")}
        </strong>
        <p>{contact.role ?? "Role not provided"}</p>
        <span className={styles.badge}>
          {contact.status === "SOURCE_PROVIDED" &&
          contact.verification?.ruleVersion === "contact-multisource-v2"
            ? "Identity & contact cross-checked"
            : contact.referenceOnly
              ? "Reference only"
              : "Unverified contact"}
        </span>
        {contact.purchasingAuthority === "UNCONFIRMED" ? (
          <p>Purchase authority for this sign is unconfirmed.</p>
        ) : null}
      </div>
    </div>
  ) : (
    <div className={styles.contactCard}>
      <span className={styles.avatar}>?</span>
      <div>
        <strong>Contact not yet found</strong>
        <p>No sourced decision-maker or business contact is available.</p>
      </div>
    </div>
  );
  return (
    <div className={styles.details}>
      <div
        className={styles.tabs}
        role="tablist"
        aria-label="Opportunity detail tabs"
      >
        {tabs.map(([value, label]) => (
          <button
            key={value}
            id={`detail-tab-${value}`}
            role="tab"
            aria-controls="detail-content"
            aria-selected={tab === value}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => setTab(value)}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const index = tabs.findIndex(([name]) => name === tab);
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? 2
                    : (index + (event.key === "ArrowRight" ? 1 : 2)) % 3;
              setTab(tabs[next]![0]);
              requestAnimationFrame(() =>
                document
                  .getElementById(`detail-tab-${tabs[next]![0]}`)
                  ?.focus(),
              );
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        id="detail-content"
        role="tabpanel"
        aria-labelledby={`detail-tab-${tab}`}
        className={styles.content}
      >
        {tab === "overview" ? (
          <>
            <section className={styles.section}>
              <div className={styles.priority}>
                <span className={styles.score}>{record.score ?? "—"}</span>
                <div>
                  <strong>
                    {record.score === null
                      ? "Review the available evidence"
                      : record.score >= 75
                        ? "Worth reviewing now"
                        : record.score >= 55
                          ? "A promising next conversation"
                          : "Keep watching this opportunity"}
                  </strong>
                  <p>Contact priority · Source assessment</p>
                </div>
              </div>
              <p className={styles.reason}>{assessment.reason}</p>
            </section>
            <section className={styles.section}>
              <h3>Why now</h3>
              <div className={styles.facts}>
                {[
                  ["Expected opening", reportedOpening ?? "Not provided"],
                  ["Procurement stage", assessment.stage],
                  ["Industry", facts?.industryLabel ?? "Not provided"],
                  [
                    "Assessment confidence",
                    archive
                      ? archiveIdentityLabel(archive.identityStatus)
                      : "Not assessed",
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              {reportedOpening && openingSourceUrl ? (
                <p className={styles.note}>
                  <a
                    href={openingSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Opening expectation source ↗
                  </a>{" "}
                  · Reported estimate; opening date is not confirmed.
                </p>
              ) : null}
              <p className={styles.note}>
                Procurement stage is an evidence-based caution, not confirmation
                that a supplier has or hasn&apos;t been selected. Signal dates
                are not opening dates.
              </p>
            </section>
            {archive ? (
              <section className={styles.section}>
                <h3>Archive facts</h3>
                <div className={styles.facts}>
                  {[
                    [
                      "Permit number",
                      facts?.permitNumber ??
                        latest?.permitNumber ??
                        "Not provided",
                    ],
                    ["Permit type", facts?.permitType ?? "Not provided"],
                    ["Work class", facts?.workClass ?? "Not provided"],
                    ["Subtype", facts?.subType ?? "Not provided"],
                    ["Record status", latest?.recordStatus ?? "Not provided"],
                    [
                      "Source agency",
                      facts?.sourceAgency ?? latest?.source ?? "Not provided",
                    ],
                    ["Location", locality ?? record.address],
                    ["Planned use", archive.plannedUse],
                    [
                      "Business identity",
                      archiveIdentityLabel(archive.identityStatus),
                    ],
                    [
                      "Supplier selection",
                      archiveSupplierLabel(archive.supplierSelection),
                    ],
                    [
                      "Sign applications",
                      archiveSignLabel(archive.signCheck.status),
                    ],
                    ["Sign check date", date(archive.signCheck.checkedAt)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
                {facts?.description ? (
                  <>
                    <h3>Scope of work</h3>
                    <p>{facts.description}</p>
                  </>
                ) : null}
                {facts?.postalStatus === "CONFLICT" ? (
                  <p className={styles.note}>
                    ZIP code needs review:{" "}
                    {facts.postalNotes ?? "Public sources disagree."}
                  </p>
                ) : null}
                <p className={styles.note}>
                  These facts come from the read-only research archive. An
                  unconfirmed identity or supplier decision stays unconfirmed; a
                  contact is published only after independent cross-checks.
                </p>
              </section>
            ) : null}
            <section className={styles.section}>
              <h3>Recommended contact</h3>
              {contactCard}
              <button
                className={styles.action}
                onClick={() => setTab("contact")}
              >
                Review contact details →
              </button>
            </section>
            <section className={styles.section}>
              <h3>Latest signal</h3>
              <div className={styles.evidence}>
                <span className={styles.dot} />
                <div>
                  <strong>{record.signal}</strong>
                  <p>{latest?.source ?? "Source not provided"}</p>
                  <small>{date(record.signalDate)} · Signal date</small>
                </div>
              </div>
              <button
                className={styles.link}
                onClick={() => setTab("evidence")}
              >
                View source evidence ({record.evidence.length}) →
              </button>
            </section>
          </>
        ) : tab === "contact" ? (
          <>
            <section className={styles.section}>
              {contactCard}
              <div className={styles.contactDetails}>
                <span>Email: {contact?.email ?? "Not found"}</span>
                <span>
                  Phone:{" "}
                  {contact?.phone ? (
                    <ContactPhone contact={contact} contacts={contacts} />
                  ) : (
                    "Not provided"
                  )}
                  {contact?.phone && ` · ${phoneLabel(contact)}`}
                </span>
                {contacts
                  .filter(
                    (other) =>
                      other.id !== contact?.id &&
                      other.phone &&
                      other.status !== "SUPPRESSED",
                  )
                  .map((other) => (
                    <span key={other.id}>
                      {phoneLabel(other)} ·{" "}
                      <ContactPhone contact={other} contacts={contacts} /> ·{" "}
                      <a
                        href={other.provenance.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Source ↗
                      </a>
                    </span>
                  ))}
                <span>Role: {contact?.role ?? "Not provided"}</span>
                {publicBusinessUrl(contact?.website) || websiteUrl ? (
                  <span>
                    Website:{" "}
                    <a
                      href={publicBusinessUrl(contact?.website) ?? websiteUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {publicBusinessUrl(contact?.website) ?? websiteUrl}
                    </a>
                  </span>
                ) : null}
              </div>
              {contact ? (
                <p className={styles.note}>
                  Source:{" "}
                  <a
                    href={contact.provenance.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {contact.provenance.sourceKey} ↗
                  </a>{" "}
                  · Checked {date(contact.provenance.observedAt)}
                  {contact.provenance.attribution ? (
                    <> · {contact.provenance.attribution}</>
                  ) : null}
                </p>
              ) : null}
            </section>
            <section className={styles.section}>
              <h3>Email</h3>
              <p>
                Contact details must be verified before outreach. Email sending
                and AI follow-ups are not connected in this stage.
              </p>
              {contacts.some((item) => item.status === "SUPPRESSED") ? (
                <p>
                  Some contacts are marked “Do not contact” and cannot be used
                  for outreach.
                </p>
              ) : null}
            </section>
          </>
        ) : (
          <>
            <section className={styles.section}>
              <h3>What supports this opportunity</h3>
              <p>
                Source records support a potential signage need. They do not
                confirm an open purchasing decision.
              </p>
              {record.evidence.map((item) => (
                <article
                  className={styles.source}
                  key={`${item.sourceKey}:${item.recordId}:${item.rawHash}`}
                >
                  <span className={styles.label}>{item.source}</span>
                  <strong>{record.signal}</strong>
                  <p>
                    Permit number:{" "}
                    {facts?.permitNumber ?? item.permitNumber ?? "Not provided"}{" "}
                    · {facts?.sourceAgency ?? item.source}
                  </p>
                  <p>
                    {item.recordStatus ?? "Status not provided"} ·{" "}
                    {item.applicationDecision ?? "Decision not provided"}
                  </p>
                  <div className={styles.sourceDates}>
                    <span>Published / effective: {date(item.publishedAt)}</span>
                    <span>Last observed: {date(item.observedAt)}</span>
                  </div>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    Open original source ↗
                  </a>
                  {opportunitySourceNotice(item) ? (
                    <p>{opportunitySourceNotice(item)}</p>
                  ) : null}
                  <details>
                    <summary>Record & provenance</summary>
                    <dl>
                      <dt>Record ID</dt>
                      <dd>{item.recordId}</dd>
                      <dt>License</dt>
                      <dd>{item.license}</dd>
                      <dt>Observed UTC</dt>
                      <dd>{item.observedAt}</dd>
                      <dt>Raw hash</dt>
                      <dd>{item.rawHash}</dd>
                    </dl>
                  </details>
                </article>
              ))}
            </section>
            {archive ? (
              <section className={styles.section}>
                <h3>Sign application check</h3>
                <article className={styles.source}>
                  <span className={styles.label}>
                    {archiveSignLabel(archive.signCheck.status)}
                  </span>
                  <p>
                    Queried public sign records for{" "}
                    {archive.signCheck.evidence.scope &&
                    typeof archive.signCheck.evidence.scope === "object"
                      ? evidenceValue(
                          (
                            archive.signCheck.evidence.scope as Record<
                              string,
                              unknown
                            >
                          ).address,
                        )
                      : record.address}
                    {archive.unit ? ` · Unit ${archive.unit}` : ""}. Status:{" "}
                    {evidenceValue(archive.signCheck.evidence.status)}.
                  </p>
                  <div className={styles.sourceDates}>
                    <span>
                      Sign permit rows:{" "}
                      {evidenceValue(
                        archive.signCheck.evidence.signConstructionRows,
                      )}
                    </span>
                    <span>
                      Business sign rows:{" "}
                      {evidenceValue(archive.signCheck.evidence.sbRows)}
                    </span>
                    <span>Checked: {date(archive.signCheck.checkedAt)}</span>
                    <span>
                      Snapshot freshness:{" "}
                      {evidenceValue(
                        archive.signCheck.evidence.freshnessStatus,
                      )}
                    </span>
                  </div>
                  {(
                    [
                      [
                        "Sign permit query",
                        archive.signCheck.evidence.signConstructionQueryUrl,
                      ],
                      [
                        "Business sign query",
                        archive.signCheck.evidence.sbQueryUrl,
                      ],
                    ] as const
                  ).map(([label, url]) =>
                    typeof url === "string" && /^https:\/\//.test(url) ? (
                      <React.Fragment key={label}>
                        <a href={url} target="_blank" rel="noreferrer">
                          {label} ↗
                        </a>{" "}
                      </React.Fragment>
                    ) : null,
                  )}
                  <p className={styles.note}>
                    No match means no matching record was found in the queried
                    public data. Publication delays and missing records may
                    apply; it does not confirm that the supplier is still
                    undecided.
                  </p>
                </article>
              </section>
            ) : null}
            <section className={styles.section}>
              <h3>How we interpret it</h3>
              <p>{assessment.stage}</p>
              <p className={styles.note}>
                A general contractor or architect is not automatically a signage
                supplier. An absent sign permit is not proof of an open
                purchasing decision. Scores rank signals and are not confidence
                percentages.
              </p>
              {record.scoreBreakdown ? (
                <details className={styles.scoreDetails}>
                  <summary>Priority score breakdown</summary>
                  <p>
                    Demand {record.scoreBreakdown.intent} + timing{" "}
                    {record.scoreBreakdown.timing} + fit{" "}
                    {record.scoreBreakdown.fit} + reachability{" "}
                    {record.scoreBreakdown.reachability} + corroboration{" "}
                    {record.scoreBreakdown.corroboration} − penalties{" "}
                    {record.scoreBreakdown.penalty}
                  </p>
                  <small>
                    Policy {record.scorePolicyVersion ?? "Not provided"}
                  </small>
                </details>
              ) : null}
            </section>
          </>
        )}
      </div>
      <footer className={styles.footer}>
        <span>Saved for this visit</span>
        <button onClick={onSave} aria-pressed={saved}>
          {saved ? "Saved" : "Save opportunity"}
        </button>
      </footer>
      {projectAction ? (
        <div className={styles.projectAction}>{projectAction}</div>
      ) : null}
    </div>
  );
}
