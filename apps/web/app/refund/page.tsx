import type { Metadata } from "next";

import { LegalLayout, LegalSection } from "../legal/legal-layout";

export const metadata: Metadata = {
  title: "Refund Policy",
  description: "How cancellations and refunds work for SignFlow subscriptions.",
  alternates: { canonical: "https://signflow.cn/refund" },
  robots: { index: true, follow: true },
  openGraph: {
    siteName: "SignFlow",
    type: "website",
    url: "https://signflow.cn/refund",
    title: "Refund Policy",
    description:
      "How cancellations and refunds work for SignFlow subscriptions.",
  },
};

const UPDATED = "December 16, 2026";

export default function RefundPage() {
  return (
    <LegalLayout
      active="refund"
      title="Refund Policy"
      updated={UPDATED}
      intro="This policy explains how cancellations and refunds work for SignFlow subscriptions. Payments are processed by our merchant of record (currently Paddle or CREEM)."
    >
      <LegalSection heading="Free trial">
        <p>
          When a free trial is offered, its length and any requirements are
          shown before you start it. You can cancel before the trial ends to
          avoid being charged. If you are charged in error during a trial,
          contact us and we will help arrange a refund.
        </p>
      </LegalSection>

      <LegalSection heading="Subscriptions">
        <p>
          Paid plans renew on the billing interval you select, either monthly or
          annually. Prices and plan features are shown at sign-up. You manage
          your plan and billing interval in the Billing section of your
          workspace.
        </p>
      </LegalSection>

      <LegalSection heading="Cancellations">
        <p>
          You can cancel your subscription at any time from your workspace
          billing settings. Cancellation takes effect at the end of the current
          billing period; access continues until that date. Cancelling stops
          future renewals and does not by itself refund charges already made.
        </p>
      </LegalSection>

      <LegalSection heading="Refund requests">
        <p>
          Because our Merchant of Record is the seller of record, refunds are
          reviewed and issued through the provider that processed your charge,
          subject to its refund terms. If something went wrong with a charge,
          you were billed in error, or a paid feature did not work as described,
          contact us and we will review your request and help process it.
        </p>
        <p>
          To request a refund, email{" "}
          <a href="mailto:support@signflow.cn">support@signflow.cn</a> with your
          account email and a brief description of the issue. We do not store
          your full payment card details; those are handled by the payment
          provider.
        </p>
      </LegalSection>

      <LegalSection heading="Changes to this policy">
        <p>
          We may update this policy from time to time. The “Last updated” date
          at the top of this page reflects the most recent version.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
