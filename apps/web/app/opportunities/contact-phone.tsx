import * as React from "react";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import { phoneWhatsAppMatch } from "../../src/lib/opportunities/phone-whatsapp";
import styles from "./contact-phone.module.css";

export function ContactPhone({
  contact,
  contacts,
}: Readonly<{
  contact: OpportunityContactCandidate;
  contacts?: readonly OpportunityContactCandidate[];
}>) {
  const match = phoneWhatsAppMatch(contact, contacts);
  return (
    <span className={styles.phone}>
      {contact.phone}
      {match ? (
        <svg
          className={styles.whatsapp}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          role="img"
          aria-label="WhatsApp · Business published the same number"
          data-whatsapp-same-number="true"
        >
          <title>
            {"WhatsApp · Business published the same number. Delivery unconfirmed. Source: " +
              match.sourceUrl +
              " · " +
              match.observedAt}
          </title>
          <path d="M20.8 11.7a8.8 8.8 0 0 1-13 7.7L3 21l1.5-4.6a8.8 8.8 0 1 1 16.3-4.7Z" />
          <path
            d="m8.3 7.2 1.4 2.6-.9 1.1a10 10 0 0 0 4.3 4.3l1.1-.9 2.6 1.4c-.3 1.5-1.3 2.2-2.7 1.8-4-1-7.3-4.3-8.3-8.3-.4-1.4.3-2.4 1.8-2.7Z"
            transform="translate(1 -1) scale(.92)"
          />
        </svg>
      ) : null}
    </span>
  );
}
