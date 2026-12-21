import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import {
  handleWorkspaceSettingsRead,
  handleWorkspaceSettingsSave,
} from "../../../src/lib/settings/workspace-settings-http";

export const dynamic = "force-dynamic";

async function dependencies() {
  const supabase = await createServerSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return error || typeof data?.claims?.sub !== "string"
        ? null
        : data.claims.sub;
    },
    async readSettings() {
      const { data, error } = await supabase.rpc("read_workspace_settings");
      if (error) throw error;
      let members: unknown = [];
      try {
        const membersResult = await supabase.rpc("read_workspace_members");
        if (!membersResult.error && membersResult.data) {
          members = (membersResult.data as { members?: unknown }).members ?? [];
        }
      } catch {
        // Members are supplementary; settings still load if the RPC is unavailable.
      }
      const settings = data as Record<string, unknown>;
      return { ...settings, members };
    },
    async saveSettings(input: {
      values: Record<string, unknown>;
      expectedVersion: number;
      idempotencyKey: string;
      actorUserId: string;
    }) {
      const { data, error } = await supabase.rpc("save_workspace_settings", {
        p_values: input.values,
        p_expected_version: input.expectedVersion,
        p_idempotency_key: input.idempotencyKey,
        p_actor_user_id: input.actorUserId,
      });
      if (error) throw error;
      return data;
    },
  };
}

export async function GET(): Promise<Response> {
  return handleWorkspaceSettingsRead(await dependencies());
}

export async function PUT(request: Request): Promise<Response> {
  return handleWorkspaceSettingsSave(request, await dependencies());
}
