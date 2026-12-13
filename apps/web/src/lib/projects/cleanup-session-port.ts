import type { SupabaseMockupClientLike } from "./supabase-mockup-port";
import type { CleanupSessionHttpDependencies } from "./cleanup-session-http";
export function createCleanupSessionPort(
  client: SupabaseMockupClientLike,
): Pick<CleanupSessionHttpDependencies, "loadWorkspace" | "applyCommand"> {
  async function rpc(name: string, args: Record<string, unknown>) {
    const result = await client.rpc(name, args);
    if (result.error?.code === "42501")
      throw new Error("PROJECT_ACCESS_DENIED");
    if (result.error || result.data == null)
      throw new Error("CLEANUP_DATABASE_FAILED");
    return result.data;
  }
  return {
    loadWorkspace: (actor, project, sign, photo) =>
      rpc("project_cleanup_workspace", {
        p_actor_user_id: actor,
        p_project_id: project,
        p_sign_id: sign,
        p_photo_version_id: photo,
      }),
    applyCommand: (i) =>
      rpc(
        i.operation === "GENERATE" || i.operation === "REFINE"
          ? "apply_direct_cleanup_session_command"
          : "apply_cleanup_session_command",
        {
          p_project_id: i.projectId,
          p_sign_id: i.signId,
          p_operation: i.operation,
          p_payload: i.payload,
          p_idempotency_key: i.idempotencyKey,
          p_command_hash: i.commandHash,
          p_trace_id: i.traceId,
        },
      ),
  };
}
