import { ApplicationShell } from "../application-shell";
import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { SettingsPanel } from "./settings-panel";

export default async function SettingsPage({ searchParams }: Readonly<{searchParams: Promise<{tab?: string}>}>) {
  const [session, query] = await Promise.all([readServerWorkspaceSession(), searchParams]);
  const member = session.access === "MEMBER" || session.access === "SESSION_PENDING";
  return (
    <ApplicationShell active="settings" organizationName="SignFlow" organizationRole={member ? "member" : "read only"} breadcrumb={["Settings"]} access={session.access} accountIdentity={session.account} signInNext="/settings">
      <main className="product-page settings-page">{query.tab !== "pricing" ? <header className="product-heading"><div><span className="product-kicker">Workspace configuration</span><h1>Settings</h1><p>Manage organization defaults, survey behavior, pricing, billing, and your account.</p></div></header> : null}<SettingsPanel activeTab={query.tab ?? "organization"} member={member} /></main>
    </ApplicationShell>
  );
}
