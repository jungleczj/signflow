import { createServerSupabaseClient } from "../../../../../src/lib/supabase/server";
import {
  getBudgetEstimate,
  putBudgetEstimate,
  validProjectId,
  type BudgetEstimateDependencies,
} from "../../../../../src/lib/pricing/proposal-budget-estimate-http";

export const dynamic = "force-dynamic";

type Context = Readonly<{ params: Promise<{ projectId: string }> }>;

async function dependencies(): Promise<BudgetEstimateDependencies> {
  const supabase = await createServerSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return error || typeof data?.claims?.sub !== "string"
        ? null
        : data.claims.sub;
    },
    async readEstimate(input) {
      const { data, error } = await supabase.rpc("read_proposal_budget_estimate", {
        p_project_id: input.projectId,
        p_sign_id: input.signId,
        p_photo_id: input.photoId,
        p_generation_id: input.generationId,
      });
      if (error?.code === "PGRST202" || error?.code === "42883") return null;
      if (error) throw error;
      return data;
    },
    async saveEstimate(input) {
      const { data, error } = await supabase.rpc("save_proposal_budget_estimate", {
        p_project_id: input.projectId,
        p_sign_id: input.signId,
        p_photo_id: input.photoId,
        p_generation_id: input.generationId,
        p_pricing_book_version: input.pricingBookVersion,
        p_input_hash: input.inputHash,
        p_estimate_json: input.estimate,
        p_actor_user_id: input.actorUserId,
        p_idempotency_key: `proposal-budget:${input.projectId}:${input.signId}:${input.photoId}:${input.generationId}:${input.inputHash}`,
      });
      if (error?.code === "PGRST202" || error?.code === "42883") return null;
      if (error) throw error;
      return data;
    },
  };
}

async function withProject(
  context: Context,
  handler: (
    request: Request,
    projectId: number,
    deps: BudgetEstimateDependencies,
  ) => Promise<Response>,
  request: Request,
): Promise<Response> {
  const { projectId: raw } = await context.params;
  const projectId = validProjectId(raw);
  if (!projectId)
    return Response.json({ code: "BUDGET_ESTIMATE_SCOPE_INVALID" }, { status: 400 });
  return handler(request, projectId, await dependencies());
}

export async function GET(request: Request, context: Context): Promise<Response> {
  return withProject(context, getBudgetEstimate, request);
}

export async function PUT(request: Request, context: Context): Promise<Response> {
  return withProject(context, putBudgetEstimate, request);
}
