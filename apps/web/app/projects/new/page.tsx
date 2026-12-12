import { readServerWorkspaceSessionContext } from "../../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../../src/lib/auth/role-capabilities";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import {
  projectDiscoveryArchive,
  type DiscoveryArchiveOpportunity,
} from "../../../src/lib/opportunities/discovery-archive-model";
import { NewProjectForm } from "./new-project-form";

export default async function NewProjectPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const { session, identity } = await readServerWorkspaceSessionContext();
  const params = await searchParams;
  const requestedSource = params.discoveryLead;
  let access = session.access;
  let sourceOpportunity: DiscoveryArchiveOpportunity | undefined;
  let sourceError: string | undefined;
  let returnTo = "/projects/new";
  if (requestedSource !== undefined) {
    const regionKey = params.region;
    if (
      typeof requestedSource !== "string" ||
      !/^discovery:[1-9]\d*$/.test(requestedSource) ||
      typeof regionKey !== "string" ||
      !/^US:[A-Z]{2}:(CITY|COUNTY):[A-Z0-9_-]+$/.test(regionKey)
    ) {
      sourceError =
        "The source Opportunity link is invalid. Return to Discover and select it again.";
    } else {
      returnTo += `?${new URLSearchParams({ discoveryLead: requestedSource, region: regionKey })}`;
      try {
        const supabase =
          identity?.supabase ?? (await createServerSupabaseClient());
        let organizationId = "public";
        if (identity) {
          const membership = await supabase
            .from("active_memberships")
            .select("organization_id")
            .eq("user_id", identity.actorUserId)
            .eq("status", "active")
            .order("organization_id", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (membership.error) throw new Error("WORKSPACE_READ_FAILED");
          if (membership.data) {
            organizationId = String(membership.data.organization_id);
            access = "MEMBER";
          } else access = "SIGNED_IN_NO_WORKSPACE";
        }
        // Public previews use the existing business-only projection. Personal
        // contact evidence is read only with an active organization membership.
        const { data, error } =
          organizationId === "public"
            ? await supabase.rpc("read_public_discovery_snapshot", {
                p_region_key: regionKey,
                p_days: 30,
                p_limit: 100,
              })
            : await supabase.rpc("read_discovery_archive", {
                p_organization_id: Number(organizationId),
                p_region_key: regionKey,
                p_days: 30,
              });
        if (error) throw new Error("DISCOVERY_READ_FAILED");
        sourceOpportunity = projectDiscoveryArchive(data, {
          organizationId,
          regionKey,
          asOf: new Date().toISOString(),
        }).find((item) => item.id === requestedSource);
        if (!sourceOpportunity) throw new Error("DISCOVERY_NOT_AVAILABLE");
      } catch {
        sourceError =
          "This Opportunity could not be loaded. Return to Discover and retry; no Project has been created.";
      }
    }
  }
  return (
    <NewProjectForm
      key={typeof requestedSource === "string" ? requestedSource : "manual"}
      access={access}
      accountIdentity={session.account}
      roleLabel={displayRole(session.role)}
      sourceOpportunity={sourceOpportunity}
      sourceError={sourceError}
      returnTo={returnTo}
    />
  );
}
