import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import { createServerSecretSupabaseClient } from "../../../src/lib/supabase/server-secret";
import { parseWorkspaceUsage } from "../../../src/lib/billing/workspace-usage";
import {
  handleChangeRole,
  handleInviteMember,
  handleRemoveMember,
  isEmailAlreadyRegistered,
  type WorkspaceMembersDependencies,
} from "../../../src/lib/settings/workspace-members-http";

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
    // Seat pre-check for the "Invite" click. Everything is server-derived:
    // the org comes from the session's active membership, the quota from the
    // verified plan, and the used count from the read-only usage RPC. The
    // authoritative DB RPC is still enforced inside inviteMember() below.
    async checkSeatCapacity() {
      const { data: membership, error: memberError } = await supabase
        .from("active_memberships")
        .select("organization_id")
        .eq("user_id", (await actorUserId()) ?? "")
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      if (memberError || !membership) throw new Error("SEAT_CHECK_NO_WORKSPACE");

      const org = Number(membership.organization_id);
      if (!Number.isSafeInteger(org) || org < 1) throw new Error("SEAT_CHECK_INVALID_WORKSPACE");

      const { loadEntitlementSnapshot } = await import(
        "../../../src/lib/billing/entitlements"
      );
      const { createEntitlementDeps } = await import(
        "../../../src/lib/billing/entitlements-server"
      );
      const { UNLIMITED } = await import(
        "../../../src/lib/billing/plan-entitlements"
      );
      const snapshot = await loadEntitlementSnapshot(
        createEntitlementDeps(),
        org,
      );
      // A free workspace is limited to the owner's single seat. Existing
      // memberships are not removed, but no additional invite may be created.
      if (!snapshot.subscribed || !snapshot.quotas)
        return { allowed: false, used: 1, quota: 1 };

      const quota = snapshot.quotas.seats;
      if (quota === UNLIMITED)
        return { allowed: true, used: 0, quota: UNLIMITED };

      const { data: usageData, error: usageError } = await supabase.rpc(
        "workspace_usage",
      );
      if (usageError) throw new Error("SEAT_CHECK_USAGE_FAILED");
      // workspace_usage() returns a single jsonb OBJECT, not an array. Parsing
      // it as an array made `used` always 0 and silently bypassed this gate.
      const used = parseWorkspaceUsage(usageData).seats;
      return { allowed: used < quota, used, quota };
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
      // `email_exists` (422).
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
      let emailDelivery: "not_required" | "sent" | "failed" = "not_required";

      if (!userId) {
        // Preferred path: Supabase creates the account and sends the
        // activation link in one call. Try it first so the email goes out
        // whenever the mail transport is healthy.
        const { data: invited, error: inviteError } =
          await admin.auth.admin.inviteUserByEmail(email, {
            data: { invited_role: role },
          });
        if (!inviteError) {
          userId = invited.user?.id ?? null;
          emailDelivery = "sent";
        } else if (isEmailAlreadyRegistered(inviteError)) {
          // Race: account created between the lookup and the invite. There is
          // nothing to deliver; that account can already sign in.
          userId = await findUserId();
        } else {
          // Mail transport failed (or the call failed for another reason).
          // The account may still have been created before the mail step, so
          // re-check. If not, create the account directly WITHOUT depending on
          // email delivery, then report the failure to the owner so they can
          // tell the invitee to reset their password.
          emailDelivery = "failed";
          userId = await findUserId();
          if (!userId) {
            const { data: created, error: createError } =
              await admin.auth.admin.createUser({
                email,
                email_confirm: false,
                app_metadata: { invited_role: role },
              });
            if (createError && !isEmailAlreadyRegistered(createError))
              throw createError;
            userId = created.user?.id ?? (await findUserId());
          }
        }
      }
      if (!userId) throw new Error("MEMBER_INVITE_NO_USER");

      // Core effect: membership is written regardless of email delivery.
      // Idempotent: re-adding an active member returns { reused: true }.
      const { data, error } = await supabase.rpc("add_workspace_member", {
        p_user_id: userId,
        p_role: role,
      });
      if (error) throw error;
      return { ...(data as object), email, emailDelivery };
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
