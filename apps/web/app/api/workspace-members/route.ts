import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import { createServerSecretSupabaseClient } from "../../../src/lib/supabase/server-secret";
import {
  handleChangeRole,
  handleInviteMember,
  handleRemoveMember,
  isEmailAlreadyRegistered,
  type WorkspaceMembersDependencies,
} from "../../../src/lib/settings/workspace-members-http";
import { loadEntitlementSnapshot } from "../../../src/lib/billing/entitlements";
import { createEntitlementDeps } from "../../../src/lib/billing/entitlements-server";

export const dynamic = "force-dynamic";

async function dependencies(): Promise<WorkspaceMembersDependencies> {
  const supabase = await createServerSupabaseClient();
  const admin = createServerSecretSupabaseClient();
  const actorUserId = async (): Promise<string | null> => {
    const { data, error } = await supabase.auth.getClaims();
    return error || typeof data?.claims?.sub !== "string"
      ? null
      : data.claims.sub;
  };
  return {
    verifiedActorUserId: actorUserId,
    async hasPaidSubscription() {
      try {
        const userId = await actorUserId();
        if (!userId) return false;
        const { data: membership, error } = await supabase
          .from("active_memberships")
          .select("organization_id")
          .eq("user_id", userId)
          .eq("status", "active")
          .order("organization_id")
          .limit(1)
          .maybeSingle();
        if (error || !membership) return false;
        const organizationId = Number(membership.organization_id);
        if (!Number.isSafeInteger(organizationId) || organizationId < 1)
          return false;
        const snapshot = await loadEntitlementSnapshot(
          createEntitlementDeps(),
          organizationId,
        );
        return snapshot.subscribed;
      } catch {
        return false;
      }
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
      // A person can already have an account (e.g. they signed up or were
      // invited before) without being in this workspace. Reuse that account
      // instead of sending a second invite, which Supabase rejects with
      // `email_exists` (422) and previously aborted the whole flow before the
      // membership was ever attached.
      const findUserId = async (): Promise<string | null> => {
        const { data, error } = await admin.auth.admin.listUsers({
          page: 1,
          perPage: 200,
        });
        if (error) throw error;
        const match = (data?.users ?? []).find(
          (user) => (user.email ?? "").toLowerCase() === email,
        );
        return match?.id ?? null;
      };

      let userId: string | null = await findUserId();
      if (!userId) {
        const { data: invited, error: inviteError } =
          await admin.auth.admin.inviteUserByEmail(email, {
            data: { invited_role: role },
          });
        if (inviteError) {
          // Race: account created between the lookup and the invite.
          if (!isEmailAlreadyRegistered(inviteError)) throw inviteError;
          userId = await findUserId();
        } else {
          userId = invited.user?.id ?? null;
        }
      }
      if (!userId) throw new Error("MEMBER_INVITE_NO_USER");

      // Idempotent: re-adding an active member returns { reused: true }.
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
