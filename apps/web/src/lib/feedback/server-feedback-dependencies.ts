import "server-only";

import { createServerSupabaseClient } from "../supabase/server";
import { createServerSecretSupabaseClient } from "../supabase/server-secret";
import type {
  FeedbackTicketCreateInput,
  FeedbackTicketCreateResult,
  FeedbackTicketDependencies,
} from "./feedback-ticket-http";

export const FEEDBACK_STORAGE_BUCKET = "feedback-attachments";

export async function createFeedbackServerDependencies(): Promise<FeedbackTicketDependencies> {
  const requestClient = await createServerSupabaseClient();
  const admin = createServerSecretSupabaseClient();

  let cachedAuthUser:
    | Readonly<{ id: string; email: string | null }>
    | null
    | undefined;

  async function readAuthUser() {
    if (cachedAuthUser !== undefined) return cachedAuthUser;
    const { data, error } = await requestClient.auth.getUser();
    cachedAuthUser =
      error || !data.user
        ? null
        : { id: data.user.id, email: data.user.email ?? null };
    return cachedAuthUser;
  }

  return {
    async verifiedActorUserId() {
      return (await readAuthUser())?.id ?? null;
    },
    async actorEmail() {
      return (await readAuthUser())?.email ?? null;
    },
    async uploadAttachment(input) {
      const bucket = admin.storage.from(FEEDBACK_STORAGE_BUCKET);
      const { error } = await bucket.upload(input.objectPath, input.bytes, {
        cacheControl: "31536000",
        contentType: input.contentType,
        upsert: false,
      });
      if (!error) return "CREATED";
      if (isStorageConflict(error)) {
        const verification = await bucket.createSignedUrl(input.objectPath, 30);
        if (!verification.error && verification.data?.signedUrl) return "REPLAYED";
      }
      throw error;
    },
    async removeAttachment(objectPath) {
      const { error } = await admin.storage
        .from(FEEDBACK_STORAGE_BUCKET)
        .remove([objectPath]);
      if (error) throw error;
    },
    async createTicket(
      input: FeedbackTicketCreateInput,
    ): Promise<FeedbackTicketCreateResult> {
      const { data, error } = await admin.rpc("create_feedback_ticket", {
        p_id: input.ticketId,
        p_actor_user_id: input.actorUserId,
        p_contact_email: input.contactEmail,
        p_feedback_type: input.type,
        p_priority: input.priority,
        p_subject: input.subject,
        p_description: input.description,
        p_notify_on_ship: input.notifyOnShip,
        p_context_json: input.context,
        p_attachments: input.attachments.map((attachment) => ({
          objectPath: attachment.objectPath,
          fileName: attachment.fileName,
          contentType: attachment.contentType,
          byteSize: attachment.byteSize,
          sha256: attachment.sha256,
        })),
        p_idempotency_key: input.idempotencyKey,
      });
      if (error) throw new Error(error.message);
      if (
        !data ||
        typeof data !== "object" ||
        typeof (data as { ticketId?: unknown }).ticketId !== "string"
      ) {
        throw new Error("FEEDBACK_CREATE_RESULT_INVALID");
      }
      const result = data as {
        ticketId: string;
        saved?: unknown;
        createdAt?: unknown;
      };
      return {
        ticketId: result.ticketId,
        saved: result.saved === true,
        createdAt:
          typeof result.createdAt === "string" ? result.createdAt : null,
      };
    },
  };
}

function isStorageConflict(error: unknown): boolean {
  const candidate = error as { message?: unknown; statusCode?: unknown } | null;
  return (
    candidate?.statusCode === 409 ||
    /already exists|duplicate/i.test(String(candidate?.message ?? ""))
  );
}
