import { ApplicationShell } from "../application-shell";
import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../src/lib/auth/role-capabilities";
import { BillingPanel } from "./billing-panel";

/**
 * Standalone billing page. Kept separate from Settings so existing UI is not
 * modified. Paddle credentials are fetched server-side via /api/billing/*
 * and never rendered here.
 */
export default async function BillingPage() {
  const session = await readServerWorkspaceSession();
  const member =
    session.access === "MEMBER" || session.access === "SESSION_PENDING";
  return (
    <ApplicationShell
      active="settings"
      organizationName="SignFlow"
      organizationRole={member ? displayRole(session.role) : "read only"}
      breadcrumb={["Settings", "Billing"]}
      access={session.access}
      accountIdentity={session.account}
      signInNext="/billing"
    >
      <main className="product-page">
        <BillingPanel
          member={member}
          canCancel={session.capabilities?.manageBilling ?? false}
        />
      </main>
    </ApplicationShell>
  );
}
