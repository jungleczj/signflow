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

export async function readServerWorkspaceSession(): Promise<ServerWorkspaceSession> {
  const cookieStore = await cookies();
  const access = await resolveWorkspaceAccess({
    async hasSessionCredential() {
      return cookieStore.getAll().some(({ name, value }) =>
        /^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(name) && value.length > 0
      );
    },
  });
  if (access === "PUBLIC") return { access, account: null };

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error) return { access, account: null };
    return {
      access,
      account: accountIdentityFromClaims(
        data?.claims as Readonly<Record<string, unknown>> | undefined,
      ),
    };
  } catch {
    return { access, account: null };
  }
}

export async function readServerWorkspaceAccess(): Promise<WorkspaceAccess> {
  return (await readServerWorkspaceSession()).access;
}
