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
    if (error) return fallback;
    const actorUserId = data?.claims?.sub;
    return {
      session: {
        access,
        account: accountIdentityFromClaims(
          data?.claims as Readonly<Record<string, unknown>> | undefined,
        ),
      },
      identity:
        typeof actorUserId === "string" ? { supabase, actorUserId } : null,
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
