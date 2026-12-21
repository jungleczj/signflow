import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import { createServerSecretSupabaseClient } from "../../../src/lib/supabase/server-secret";
import {
  handleChangeRole,
  handleInviteMember,
  handleRemoveMember,
  type WorkspaceMembersDependencies,
} from "../../../src/lib/settings/workspace-members-http";

export const dynamic = "force-dynamic";

async function dependencies(): Promise<WorkspaceMembersDependencies> {
  const supabase = await createServerSupabaseClient();
  const admin = createServerSecretSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return error || typeof data?.claims?.sub !== "string"
        ? null
        : data.claims.sub;
    },
    async changeRole(targetUserId, role) {
      const { data, error } = await supabase.rpc("update_workspace_member_role", {
        p_target_user_id: targetUserId,
        p_role: role,
      });
      if (error) throw error;
      return data;
    },
    async removeMember(targetUserId) {
      const { data, error } = await supabase.rpc("remove_workspace_member", {
        p_target_user_id: targetUserId,
      });
      if (error) throw error;
      return data;
    },
    async inviteMember({ email, role }) {
      // Send the invite via the admin API, then attach the resulting user to
      // the actor's organization through the member command RPC.
      const { data: invited, error: inviteError } =
        await admin.auth.admin.inviteUserByEmail(email, {
          data: { invited_role: role },
        });
      if (inviteError) throw inviteError;
      const userId = invited.user?.id;
      if (!userId) throw new Error("MEMBER_INVITE_NO_USER");
      const { data, error } = await supabase.rpc("add_workspace_member", {
        p_user_id: userId,
        p_role: role,
      });
      if (error) throw error;
      return { ...(data as object), email };
    },
  };
}

export async function PATCH(request: Request): Promise<Response> {
  return handleChangeRole(request, await dependencies());
}

export async function DELETE(request: Request): Promise<Response> {
  return handleRemoveMember(request, await dependencies());
}

export async function POST(request: Request): Promise<Response> {
  return handleInviteMember(request, await dependencies());
}
