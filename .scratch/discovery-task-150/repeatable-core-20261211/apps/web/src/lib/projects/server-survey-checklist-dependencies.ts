import { createServerSupabaseClient } from "../supabase/server";
import type { SurveyChecklistDependencies } from "./survey-checklist-http";
import { createSupabaseSurveyChecklistPort } from "./supabase-survey-checklist-port";
export async function createSurveyChecklistServerDependencies(): Promise<SurveyChecklistDependencies> {
  const supabase = await createServerSupabaseClient();
  return {
    port: createSupabaseSurveyChecklistPort(supabase),
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return !error && typeof data?.claims?.sub === "string"
        ? data.claims.sub
        : null;
    },
  };
}
