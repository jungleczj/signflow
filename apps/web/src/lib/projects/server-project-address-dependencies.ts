import { request as httpsRequest } from "node:https";

import { createServerSupabaseClient } from "../supabase/server";
import {
  createGooglePlacesAddressProvider,
  GooglePlacesAddressError,
  type GooglePlacesAddressProvider,
} from "./google-places-address";
import type { ProjectAddressHttpDependencies } from "./project-address-http";
import { sharedProjectAddressRateLimiter } from "./project-address-rate-limit";

/**
 * Next's patched server fetch may route through a development proxy that
 * rejects TLS to Google Places. Keep a direct node:https transport as a
 * fallback, but prefer the normal fetch path because it works in typical
 * serverless deployments.
 */
function addressProviderFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const url = new URL(
    typeof input === "string" || input instanceof URL
      ? input.toString()
      : input.url,
  );
  if (url.protocol !== "https:") {
    return Promise.reject(new Error("ADDRESS_PROVIDER_PROTOCOL_INVALID"));
  }
  const body = typeof init.body === "string" ? init.body : undefined;
  const headers = new Headers(init.headers);
  if (body && !headers.has("content-length")) {
    headers.set("content-length", String(Buffer.byteLength(body)));
  }

  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: init.method ?? "GET",
        headers: Object.fromEntries(headers.entries()),
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) =>
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk),
        );
        res.on("end", () => {
          const responseHeaders = new Headers();
          for (const [name, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) {
              for (const item of value) responseHeaders.append(name, item);
            } else if (value !== undefined) {
              responseHeaders.append(name, value);
            }
          }
          resolve(
            new Response(Buffer.concat(chunks), {
              status: res.statusCode ?? 502,
              statusText: res.statusMessage,
              headers: responseHeaders,
            }),
          );
        });
      },
    );
    const signal = init.signal;
    if (signal) {
      if (signal.aborted) {
        reject(signal.reason ?? new Error("ADDRESS_PROVIDER_ABORTED"));
        return;
      }
      signal.addEventListener("abort", () => req.destroy(signal.reason), {
        once: true,
      });
    }
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

export async function createProjectAddressServerDependencies(): Promise<ProjectAddressHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const apiKey =
    process.env.GOOGLE_PLACES_API_KEY?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ||
    null;

  const fetchProvider = apiKey
    ? createGooglePlacesAddressProvider({ apiKey })
    : null;
  const directProvider = apiKey
    ? createGooglePlacesAddressProvider({ apiKey, fetchImpl: addressProviderFetch })
    : null;

  async function withProviderFallback<T>(
    operation: (provider: GooglePlacesAddressProvider) => Promise<T>,
  ): Promise<T> {
    if (!fetchProvider && !directProvider) {
      throw new Error("ADDRESS_PROVIDER_NOT_CONFIGURED");
    }
    if (fetchProvider) {
      try {
        return await operation(fetchProvider);
      } catch (error) {
        // Key/permission/quota problems will not be fixed by another transport.
        if (
          error instanceof GooglePlacesAddressError &&
          (error.status === 403 || error.status === 429)
        ) {
          throw error;
        }
      }
    }
    if (!directProvider) {
      throw new Error("ADDRESS_PROVIDER_NOT_CONFIGURED");
    }
    return operation(directProvider);
  }

  return {
    autocomplete: fetchProvider || directProvider
      ? (input) => withProviderFallback((provider) => provider.autocomplete(input))
      : null,
    resolve: fetchProvider || directProvider
      ? (input) => withProviderFallback((provider) => provider.resolve(input))
      : null,
    rateLimiter: sharedProjectAddressRateLimiter,
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership(actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
        role: String(data.role),
      };
    },
  };
}
