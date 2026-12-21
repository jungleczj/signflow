import { ApplicationShell } from "../application-shell";
import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../src/lib/auth/role-capabilities";
import { SettingsPanelV2 } from "./settings-panel-v2";

export default async function SettingsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ tab?: string }> }>) {
  const [session, query] = await Promise.all([
    readServerWorkspaceSession(),
    searchParams,
  ]);
  const member =
    session.access === "MEMBER" || session.access === "SESSION_PENDING";
  return (
    <ApplicationShell
      active="settings"
      organizationName="SignFlow"
      organizationRole={member ? displayRole(session.role) : "read only"}
      breadcrumb={["Settings"]}
      access={session.access}
      accountIdentity={session.account}
      signInNext="/settings"
    >
      <main className="product-page settings-page">
        <SettingsPanelV2
          activeTab={query.tab ?? "organization"}
          member={member}
          account={session.account}
          role={session.role ?? null}
          capabilities={session.capabilities}
        />
      </main>
    </ApplicationShell>
  );
}
