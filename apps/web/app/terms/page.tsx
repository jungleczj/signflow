import type { Metadata } from "next";

import { LegalLayout, LegalSection } from "../legal/legal-layout";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The terms that govern your use of the SignFlow platform.",
  alternates: { canonical: "https://signflow.cn/terms" },
  robots: { index: true, follow: true },
  openGraph: {
    siteName: "SignFlow",
    type: "website",
    url: "https://signflow.cn/terms",
    title: "Terms of Use",
    description: "The terms that govern your use of the SignFlow platform.",
  },
};

const UPDATED = "December 16, 2026";

export default function TermsPage() {
  return (
    <LegalLayout
      active="terms"
      title="Terms of Use"
      updated={UPDATED}
      intro="These Terms of Use govern your access to and use of the SignFlow website and platform. By using SignFlow, you agree to these terms."
    >
      <LegalSection heading="Using SignFlow">
        <p>
          SignFlow is a workflow tool that helps sign companies manage
          opportunities, surveys, mockups, pricing, and proposals. You may use
          it only for lawful business purposes and in a way that does not
          interfere with the service or other users.
        </p>
        <p>
          You are responsible for the information you enter and for keeping
          access to your workspace secure.
        </p>
      </LegalSection>

      <LegalSection heading="Accounts and access">
        <p>
          Sign-in is passwordless: we use a one-time link sent to your email or
          a supported identity provider. Access is scoped to your organization
          and workspace. You must not attempt to access data belonging to
          another organization.
        </p>
      </LegalSection>

      <LegalSection heading="Opportunity data and outreach">
        <p>
          Opportunity information is assembled from public sources and is
          provided for research purposes. Public availability of a record does
          not guarantee its accuracy, that a sign project exists, or that a
          contact is reachable.
        </p>
        <p>
          SignFlow does not automatically contact people or place calls on your
          behalf. Any decision to reach out, and the content of that outreach,
          is yours. You are responsible for complying with applicable laws and
          with any contact restrictions or suppression settings in your
          organization.
        </p>
      </LegalSection>

      <LegalSection heading="AI-assisted outputs">
        <p>
          Parts of SignFlow use AI to assist with tasks such as mockups and
          drafts. Outputs are aids for human review, not guarantees. Visual
          mockups that lack reference dimensions or reference lines are marked
          as visual-only and must not be presented as exact measurements or firm
          quotes. You remain responsible for checking any output before using it
          with a customer.
        </p>
      </LegalSection>

      <LegalSection heading="Subscriptions and billing">
        <p>
          Paid plans are billed through our merchant of record (currently Paddle
          or CREEM), which acts as seller of record. Prices, plan features, and
          billing intervals are shown at sign-up. A free trial may be offered;
          the applicable terms are shown when you start it. Cancellations and
          refunds are described in our <a href="/refund">Refund Policy</a>.
        </p>
      </LegalSection>

      <LegalSection heading="Your content">
        <p>
          You retain ownership of the content you add to SignFlow. You grant us
          a limited license to store and process that content only to provide
          and support the service. We do not use your private workspace content
          to advertise to others.
        </p>
      </LegalSection>

      <LegalSection heading="Availability and changes">
        <p>
          We aim to keep SignFlow available but do not guarantee uninterrupted
          access. We may update the platform and these terms over time. Material
          changes will be reflected by the “Last updated” date on this page.
        </p>
      </LegalSection>

      <LegalSection heading="Contact">
        <p>
          Questions about these terms can be sent to{" "}
          <a href="mailto:support@signflow.cn">support@signflow.cn</a>.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
