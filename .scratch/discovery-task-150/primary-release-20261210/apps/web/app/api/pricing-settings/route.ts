import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import {
  readPricingSettings,
  savePricingSettings,
} from "../../../src/lib/pricing/pricing-settings-http";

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
    async readBook() {
      const { data, error } = await supabase.rpc("read_pricing_book");
      if (error) throw error;
      return data;
    },
    async saveBook(input: {
      values: Record<string, string>;
      expectedVersion: number;
      idempotencyKey: string;
      actorUserId: string;
    }) {
      const { data, error } = await supabase.rpc("save_pricing_book", {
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
  try {
    return readPricingSettings(await dependencies());
  } catch {
    return Response.json({ code: "PRICING_BOOK_UNAVAILABLE" }, { status: 503 });
  }
}

export async function PUT(request: Request): Promise<Response> {
  try {
    return savePricingSettings(request, await dependencies());
  } catch {
    return Response.json({ code: "PRICING_SAVE_UNAVAILABLE" }, { status: 503 });
  }
}
