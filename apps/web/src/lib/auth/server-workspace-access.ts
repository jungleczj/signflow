import { cookies } from "next/headers";

import {
  resolveWorkspaceAccess,
  type WorkspaceAccess,
} from "./workspace-access";
import {
  accountIdentityFromClaims,
  type AccountIdentity,
} from "./account-presentation";
import {
  capabilitiesForRole,
  type Capabilities,
} from "./role-capabilities";
import { createServerSupabaseClient } from "../supabase/server";

export type ServerWorkspaceSession = Readonly<{
  access: WorkspaceAccess;
  account: AccountIdentity | null;
  /** Role in the active workspace, read from active_memberships (server authority). */
  role?: string | null;
  /** Capabilities derived from role; least privilege when there is no role. */
  capabilities?: Capabilities;
}>;

type ServerWorkspaceSessionContext = Readonly<{
  session: ServerWorkspaceSession;
  identity: Readonly<{
    supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
    actorUserId: string;
  }> | null;
}>;

export async function readServerWorkspaceSessionContext(): Promise<ServerWorkspaceSessionContext> {
  const cookieStore = await cookies();
  let access = await resolveWorkspaceAccess({
    async hasSessionCredential() {
      return cookieStore
        .getAll()
        .some(
          ({ name, value }) =>
            /^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(name) &&
            value.length > 0,
        );
    },
  });
  const noCapabilities = capabilitiesForRole(null);
  const fallback = {
    session: { access, account: null, role: null, capabilities: noCapabilities },
    identity: null,
  };
  if (access === "PUBLIC") return fallback;

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = error
      ? null
      : (data?.claims as Readonly<Record<string, unknown>> | undefined);
    let actorUserId = typeof claims?.sub === "string" ? claims.sub : null;
    let account = accountIdentityFromClaims(claims);

    // Some valid sessions have no display name in their JWT claims. Use the
    // verified Auth user for presentation, never for workspace authorization.
    if (!actorUserId || !account?.name) {
      try {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        const user = userError ? null : userData.user;
        if (user && (!actorUserId || user.id === actorUserId)) {
          actorUserId = user.id;
          account =
            accountIdentityFromClaims({
              email: user.email,
              user_metadata: user.user_metadata,
            }) ?? account;
        }
      } catch {
        // A profile lookup failure must not discard otherwise valid claims.
      }
    }

    if (!actorUserId) return fallback;

    // Resolve the member's real role in the active workspace. This is the
    // server-authoritative value used to drive UI capabilities; RLS/RPCs
    // remain the enforcement layer. Least privilege if lookup fails.
    let role: string | null = null;
    let membershipResolved = false;
    try {
      const { data: membership, error: roleError } = await supabase
        .from("active_memberships")
        .select("role")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      if (!roleError) {
        membershipResolved = true;
        if (membership && typeof membership.role === "string") role = membership.role;
      }
    } catch {
      // Role lookup failure must not discard an otherwise valid session.
    }

    // The cookie-only resolver cannot know whether a workspace exists. The
    // verified membership result is authoritative, so resolve it here instead
    // of leaving signed-in owners stuck on "Checking workspace" forever.
    if (role) {
      access = "MEMBER";
    } else if (membershipResolved && access === "SESSION_PENDING") {
      access = "SIGNED_IN_NO_WORKSPACE";
    }

    return {
      session: {
        access,
        account,
        role,
        capabilities: capabilitiesForRole(role),
      },
      identity: { supabase, actorUserId },
    };
  } catch {
    return fallback;
  }
}

export async function readServerWorkspaceSession(): Promise<ServerWorkspaceSession> {
  return (await readServerWorkspaceSessionContext()).session;
}

export async function readServerWorkspaceAccess(): Promise<WorkspaceAccess> {
  return (await readServerWorkspaceSession()).access;
}
