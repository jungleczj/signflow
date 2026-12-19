import type { Metadata } from "next";

import {
  LegalLayout,
  LegalSection,
} from "../legal/legal-layout";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How SignFlow collects, uses, and protects information when you use the platform.",
  alternates: { canonical: "https://signflow.cn/privacy" },
  robots: { index: true, follow: true },
};

const UPDATED = "December 16, 2026";

export default function PrivacyPage() {
  return (
    <LegalLayout
      active="privacy"
      title="Privacy Policy"
      updated={UPDATED}
      intro="This Privacy Policy explains what information SignFlow handles when you visit our website or use the SignFlow platform, why we handle it, and the choices available to you."
    >
      <LegalSection heading="Who we are">
        <p>
          SignFlow is an AI-assisted sales platform for sign companies. We help
          teams turn public opportunity signals, site surveys, mockups, pricing,
          and proposals into a single workflow. In this policy, “SignFlow,”
          “we,” and “us” refer to the operator of this service.
        </p>
        <p>
          Questions about this policy or your information can be sent to{" "}
          <a href="mailto:support@signflow.cn">support@signflow.cn</a>.
        </p>
      </LegalSection>

      <LegalSection heading="Information we handle">
        <ul>
          <li>
            <strong>Account and workspace information.</strong> When you sign in
            we receive the email address associated with your passwordless
            sign-in method and the identity provider you used. Your organization
            name and workspace settings are stored as part of your workspace.
          </li>
          <li>
            <strong>Content you add.</strong> Projects, survey notes, photos,
            mockups, quotes, and proposals you create are stored so the workflow
            can function.
          </li>
          <li>
            <strong>Public opportunity data.</strong> We collect and display
            information from public sources such as permit filings and business
            registrations to surface potential signage opportunities.
          </li>
          <li>
            <strong>Usage and device information.</strong> Basic technical data,
            such as pages viewed and browser type, is used to keep the service
            reliable and secure.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="How we use information">
        <p>
          We use the information above to provide and maintain the platform,
          generate AI-assisted outputs you request, support your team, keep the
          service secure, and meet legal obligations. We do not sell your
          personal information.
        </p>
        <p>
          We do not use publicly sourced contact information to send automated
          messages, texts, or calls. Any outreach based on opportunity data
          requires a person to review and initiate it.
        </p>
      </LegalSection>

      <LegalSection heading="Billing and payments">
        <p>
          Subscriptions are processed by our merchant of record (currently
          Paddle or CREEM), which acts as the seller of record for payments,
          invoices, taxes, and refunds. We do not collect or store full payment
          card details; card data is handled by the payment provider.
          We keep a record of your plan and subscription status so we can
          provide the features you have purchased. See our{" "}
          <a href="/refund">Refund Policy</a> for details about cancellations
          and refunds.
        </p>
      </LegalSection>

      <LegalSection heading="Data storage and security">
        <p>
          Application data is stored with Supabase, with access controls that
          separate workspaces from one another. We use reasonable technical and
          organizational measures to protect information, but no online service
          can be guaranteed completely secure.
        </p>
      </LegalSection>

      <LegalSection heading="Your choices">
        <p>
          You can request access to, correction of, or deletion of your
          information by contacting us at{" "}
          <a href="mailto:support@signflow.cn">support@signflow.cn</a>. Some
          information may need to be retained to comply with legal obligations
          or to keep the service functioning.
        </p>
      </LegalSection>

      <LegalSection heading="Children">
        <p>
          SignFlow is a business tool and is not directed to children. We do not
          knowingly collect personal information from children.
        </p>
      </LegalSection>

      <LegalSection heading="Changes to this policy">
        <p>
          We may update this policy as the product changes. The “Last updated”
          date at the top of this page will reflect the most recent version.
        </p>
      </LegalSection>

      <LegalSection heading="Contact">
        <p>
          For questions about this Privacy Policy, email{" "}
          <a href="mailto:support@signflow.cn">support@signflow.cn</a>.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
