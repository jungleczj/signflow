import { Suspense } from "react";

import { OpportunityWorkspace } from "./opportunity-workspace";

export default function OpportunitiesPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <OpportunityWorkspace />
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
