import "server-only";

import { createServerSupabaseClient } from "../supabase/server";
import {
  projectAssetObjectPath,
  PROJECT_ASSET_BUCKET,
} from "../projects/project-assets";
import type { ArtworkLibraryDependencies } from "./artwork-library-http";

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (pngSignature.some((byte, index) => bytes[index] !== byte)) return null;
  const width = (bytes[16]! << 24) | (bytes[17]! << 16) | (bytes[18]! << 8) | bytes[19]!;
  const height = (bytes[20]! << 24) | (bytes[21]! << 16) | (bytes[22]! << 8) | bytes[23]!;
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1]!;
    if (marker === 0xd9 || marker === 0xda) break;
    if (
      marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3 ||
      marker === 0xc5 || marker === 0xc6 || marker === 0xc7 || marker === 0xc9 ||
      marker === 0xca || marker === 0xcb || marker === 0xcd || marker === 0xce ||
      marker === 0xcf
    ) {
      const height = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
      const width = (bytes[offset + 7]! << 8) | bytes[offset + 8]!;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (length < 2) break;
    offset += 2 + length;
  }
  return null;
}

function parseSvgDimensions(text: string): { width: number; height: number } | null {
  const viewBox = text.match(/viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/i);
  if (viewBox) {
    const width = Math.round(Number(viewBox[1]));
    const height = Math.round(Number(viewBox[2]));
    if (width > 0 && height > 0) return { width, height };
  }
  const widthMatch = text.match(/<svg[^>]*\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i);
  const heightMatch = text.match(/<svg[^>]*\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i);
  if (widthMatch && heightMatch) {
    const width = Math.round(Number(widthMatch[1]));
    const height = Math.round(Number(heightMatch[1]));
    if (width > 0 && height > 0) return { width, height };
  }
  return null;
}

export async function createArtworkLibraryServerDependencies(): Promise<ArtworkLibraryDependencies> {
  const supabase = await createServerSupabaseClient();

  // Resolve the authenticated user once per request. getClaims is the fast
  // path; getUser refreshes a still-valid session when claims are stale.
  let userIdPromise: Promise<string | null> | null = null;
  function verifiedUserId(): Promise<string | null> {
    userIdPromise ??= (async () => {
      const { data, error } = await supabase.auth.getClaims();
      let userId = error ? null : (data?.claims?.sub as string | undefined);
      if (!userId) {
        try {
          const { data: userData, error: userError } = await supabase.auth.getUser();
          if (!userError && userData.user) userId = userData.user.id;
        } catch {
          // Keep the claims-only result when the profile lookup is unavailable.
        }
      }
      return userId ?? null;
    })();
    return userIdPromise;
  }

  return {
    async verifiedActorUserId() {
      return verifiedUserId();
    },
    async activeOrganizationId() {
      const userId = await verifiedUserId();
      if (!userId) return null;
      // The server client is bound to the `api` schema. organization_members
      // lives in `app`; active_memberships is the exposed, RLS-enforced view.
      const { data: membership } = await supabase
        .from("active_memberships")
        .select("organization_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();
      const organizationId =
        (membership as { organization_id?: string | number } | null)?.organization_id;
      return organizationId ? String(organizationId) : null;
    },
    async readLibrary() {
      const { data, error } = await supabase.rpc("read_artwork_library");
      if (error) throw error;
      return data;
    },
    async addItem(input) {
      const { data, error } = await supabase.rpc("add_artwork_library_item", {
        p_name: input.name,
        p_tags: input.tags,
        p_content_hash: input.contentHash,
        p_mime_type: input.mimeType,
        p_width: input.width,
        p_height: input.height,
        p_size_presets: input.sizePresets,
        p_project_id: input.projectId === null ? null : Number(input.projectId),
        p_background_removed: input.backgroundRemoved,
        p_actor_user_id: input.actorUserId,
      });
      if (error) throw error;
      return data;
    },
    async updateItem(input) {
      const { data, error } = await supabase.rpc("update_artwork_library_item", {
        p_id: Number(input.id),
        p_name: input.name,
        p_tags: input.tags,
        p_size_presets: input.sizePresets,
        p_project_id: input.projectId === null ? null : Number(input.projectId),
      });
      if (error) throw error;
      return data;
    },
    async deleteItem(id) {
      const { data, error } = await supabase.rpc("delete_artwork_library_item", {
        p_id: Number(id),
      });
      if (error) throw error;
      return data;
    },
    async uploadObject({ organizationId, contentHash, bytes, contentType }) {
      const path = projectAssetObjectPath(organizationId, contentHash);
      const { error } = await supabase.storage
        .from(PROJECT_ASSET_BUCKET)
        .upload(path, bytes, {
          contentType,
          cacheControl: "3600",
          upsert: false,
        });
      if (error) throw error;
    },
    async objectExists({ organizationId, contentHash }) {
      const path = projectAssetObjectPath(organizationId, contentHash);
      const { data, error } = await supabase.storage
        .from(PROJECT_ASSET_BUCKET)
        .info(path);
      return !error && Boolean(data);
    },
    async projectExists(projectId) {
      // app.projects is not exposed through the api schema. Use the RLS-
      // enforced projection RPC so association is limited to the caller's
      // own active workspace.
      const userId = await verifiedUserId();
      if (!userId) return false;
      const { error } = await supabase.rpc("project_workspace", {
        p_actor_user_id: userId,
        p_project_id: Number(projectId),
      });
      return !error;
    },
    async imageDimensions(bytes, mimeType) {
      if (mimeType === "image/png") return parsePngDimensions(bytes);
      if (mimeType === "image/jpeg") return parseJpegDimensions(bytes);
      if (mimeType === "image/svg+xml") {
        return parseSvgDimensions(new TextDecoder().decode(bytes));
      }
      return null;
    },
  };
}
