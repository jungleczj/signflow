import { cookies } from "next/headers";

import {
  resolveWorkspaceAccess,
  type WorkspaceAccess,
} from "./workspace-access";
import {
  accountIdentityFromClaims,
  type AccountIdentity,
} from "./account-presentation";
import { createServerSupabaseClient } from "../supabase/server";

export type ServerWorkspaceSession = Readonly<{
  access: WorkspaceAccess;
  account: AccountIdentity | null;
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
  const access = await resolveWorkspaceAccess({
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
  const fallback = { session: { access, account: null }, identity: null };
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
    return {
      session: {
        access,
        account,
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
