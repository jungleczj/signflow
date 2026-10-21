import { Suspense } from "react";

import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";

import { OpportunityWorkspace } from "./opportunity-workspace";

export default async function OpportunitiesPage() {
  const session = await readServerWorkspaceSession();

  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <OpportunityWorkspace access={session.access} accountIdentity={session.account} />
    </Suspense>
  );
}

function WorkspaceSkeleton() {
  return (
    <main
      className="workspace-skeleton"
      aria-busy="true"
      aria-label="Loading opportunities"
    >
      <div className="skeleton-block skeleton-title" />
      <div className="skeleton-block skeleton-toolbar" />
      <div className="skeleton-block skeleton-content" />
    </main>
  );
}
