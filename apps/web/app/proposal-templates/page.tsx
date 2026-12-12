import Link from "next/link";

import { ApplicationShell } from "../application-shell";
import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../src/lib/auth/role-capabilities";

export default async function ProposalTemplatesPage() {
  const session = await readServerWorkspaceSession();
  const member = session.access === "MEMBER";
  return (
    <ApplicationShell active="templates" organizationName="SignFlow" organizationRole={member ? displayRole(session.role) : "read only"} breadcrumb={["Templates"]} access={session.access} accountIdentity={session.account} signInNext="/proposal-templates">
      <main className="product-page templates-page">
        <header className="product-heading"><div><span className="product-kicker">Proposal system</span><h1>Templates</h1><p>Build reusable brand templates and client pages without changing sent proposals.</p></div><Link className="button primary" href={member ? "/projects" : "/login?next=%2Fproposal-templates"}>{member ? "New Template" : "Sign in to create"}</Link></header>
        <div className="template-tabs" role="tablist" aria-label="Template sections"><button role="tab" aria-selected="true">Brand Templates</button><button role="tab" aria-selected="false">Client Pages</button></div>
        <section className="template-content"><aside className="template-filter"><label>Search<input type="search" placeholder="Find a template…" /></label><div><strong>Orientation</strong><label><input type="checkbox" /> Portrait</label><label><input type="checkbox" /> Landscape</label></div><div><strong>Content</strong><label><input type="checkbox" /> Concepts</label><label><input type="checkbox" /> Maps</label><label><input type="checkbox" /> Pricing</label></div></aside><div className="template-library"><div className="template-empty"><div className="paper-stack" aria-hidden="true"><span /><span /><span /></div><h2>{member ? "No brand templates yet" : "Your template library is private"}</h2><p>{member ? "Create a template with your own Logo, colors, orientation, and semantic fields." : "Sign in to load organization templates. No third-party proposal designs are copied into SignFlow."}</p><Link className="button secondary" href={member ? "/projects" : "/login?next=%2Fproposal-templates"}>{member ? "Open a Project" : "Sign in"}</Link></div></div></section>
      </main>
    </ApplicationShell>
  );
}
