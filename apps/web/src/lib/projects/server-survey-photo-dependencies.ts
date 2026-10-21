import { createServerSupabaseClient } from "../supabase/server";
import { PROJECT_ASSET_BUCKET, projectAssetObjectPath } from "./project-assets";
import type { SurveyPhotoHttpDependencies } from "./survey-photo-http";

export async function createSurveyPhotoServerDependencies(): Promise<SurveyPhotoHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return !error && typeof data?.claims?.sub === "string"
        ? data.claims.sub
        : null;
    },
    async canProcessPhoto(organizationId, actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("role")
        .eq("organization_id", organizationId)
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .maybeSingle();
      if (error || !data) return false;
      return [
        "owner",
        "admin",
        "sales",
        "estimator",
        "designer",
        "surveyor",
      ].includes(data.role);
    },
    rpc(name, args) {
      return supabase.rpc(name, args);
    },
    async loadBytes({ organizationId, assetHash }) {
      const objectPath = projectAssetObjectPath(organizationId, assetHash);
      const { data, error } = await supabase.storage
        .from(PROJECT_ASSET_BUCKET)
        .download(objectPath);
      if (error || !data)
        throw error ?? new Error("SURVEY_PHOTO_DOWNLOAD_FAILED");
      return new Uint8Array(await data.arrayBuffer());
    },
    async storeBytes({ organizationId, assetHash, bytes, contentType }) {
      const objectPath = projectAssetObjectPath(organizationId, assetHash);
      const bucket = supabase.storage.from(PROJECT_ASSET_BUCKET);
      const { error } = await bucket.upload(objectPath, bytes, {
        cacheControl: "31536000",
        contentType,
        upsert: false,
      });
      if (!error) return;
      const storageCode = String(
        (error as { statusCode?: unknown }).statusCode ?? "",
      );
      if (
        storageCode !== "409" &&
        !/already exists|duplicate/i.test(error.message)
      )
        throw error;
      const verification = await bucket.download(objectPath);
      if (verification.error || !verification.data)
        throw verification.error ?? error;
      const storedBytes = new Uint8Array(await verification.data.arrayBuffer());
      if (!equalBytes(storedBytes, bytes)) {
        throw new Error("SURVEY_PHOTO_STORAGE_CONTENT_MISMATCH");
      }
    },
  };
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}
