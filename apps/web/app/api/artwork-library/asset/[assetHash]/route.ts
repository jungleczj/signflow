import { createServerSupabaseClient } from "../../../../../src/lib/supabase/server";
import {
  PROJECT_ASSET_BUCKET,
  projectAssetObjectPath,
} from "../../../../../src/lib/projects/project-assets";

export const dynamic = "force-dynamic";

type Context = Readonly<{ params: Promise<{ assetHash: string }> }>;

export async function GET(request: Request, context: Context): Promise<Response> {
  const { assetHash } = await context.params;
  const headers = { "cache-control": "private, max-age=300" };
  // Error responses must never be cached: a transient auth/RPC failure would
  // otherwise keep a good asset broken in the browser for the whole TTL.
  const errorHeaders = { "cache-control": "no-store" };
  if (!/^[0-9a-f]{64}$/.test(assetHash)) {
    return Response.json({ code: "ARTWORK_ASSET_INVALID" }, { status: 400, headers: errorHeaders });
  }
  const supabase = await createServerSupabaseClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  let userId = claimsError ? null : (claimsData?.claims?.sub as string | undefined);
  if (!userId) {
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (!userError && userData.user) userId = userData.user.id;
    } catch {
      // Keep the claims-only result when the profile lookup is unavailable.
    }
  }
  if (!userId) {
    return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401, headers: errorHeaders });
  }
  // The server client is bound to the `api` schema; the exposed, RLS-enforced
  // view is the authoritative membership source here.
  const { data: membership } = await supabase
    .from("active_memberships")
    .select("organization_id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("organization_id")
    .limit(1)
    .maybeSingle();
  const organizationId = (membership as { organization_id?: number | string } | null)?.organization_id;
  if (!organizationId) {
    return Response.json({ code: "ACTIVE_MEMBERSHIP_REQUIRED" }, { status: 403, headers: errorHeaders });
  }

  const path = projectAssetObjectPath(String(organizationId), assetHash);
  const download = new URL(request.url).searchParams.get("download") === "1";

  const signed = await supabase.storage
    .from(PROJECT_ASSET_BUCKET)
    .createSignedUrl(path, 300, download ? { download: true } : undefined);
  if (signed.error || !signed.data?.signedUrl) {
    return Response.json({ code: "ARTWORK_ASSET_NOT_FOUND" }, { status: 404, headers: errorHeaders });
  }
  const upstream = await fetch(signed.data.signedUrl);
  if (!upstream.ok) {
    return Response.json({ code: "ARTWORK_ASSET_NOT_FOUND" }, { status: 404, headers: errorHeaders });
  }
  const bytes = await upstream.blob();
  const contentType =
    upstream.headers.get("content-type") || bytes.type || "application/octet-stream";
  const fileName = assetHash;
  return new Response(bytes, {
    status: 200,
    headers: {
      ...headers,
      "content-type": contentType,
      "content-disposition": download
        ? `attachment; filename="${encodeURIComponent(fileName)}"`
        : "inline",
    },
  });
}
