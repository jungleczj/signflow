import { createHash, randomBytes, randomUUID } from "node:crypto";

import { lookupNppesOrganizationContacts } from "../../../src/lib/opportunities/nppes-contact-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8192;
const sourceSalt = randomBytes(32);
const budgets = new Map<string, { count: number; resetAt: number }>();

// Read-only public lookup: no authentication impersonation, tenant reads,
// credentials, persistence, logging of input/response, or outbound messaging.
export async function POST(request: Request): Promise<Response> {
  const traceId = randomUUID();
  const headers = { "cache-control": "no-store", "x-trace-id": traceId };
  const error = (code: string, status: number) =>
    Response.json({ code, traceId }, { status, headers });
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return error("PUBLIC_CONTACTS_ORIGIN_DENIED", 403);
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "application/json"
  )
    return error("PUBLIC_CONTACTS_JSON_REQUIRED", 415);
  const now = Date.now();
  for (const [key, entry] of budgets)
    if (entry.resetAt <= now) budgets.delete(key);
  // The deployment proxy supplies these headers. Retain only a salted hash,
  // and use one shared bucket when no request source is available.
  const source = (
    request.headers.get("x-forwarded-for")?.split(",")[0] ??
    request.headers.get("x-real-ip") ??
    "unknown"
  )
    .trim()
    .slice(0, 128);
  const key = createHash("sha256")
    .update(sourceSalt)
    .update(source)
    .digest("hex");
  const budget = budgets.get(key);
  if ((budget?.count ?? 0) >= 20 || (!budget && budgets.size >= 1024))
    return error("PUBLIC_CONTACTS_RATE_LIMITED", 429);
  budgets.set(key, {
    count: (budget?.count ?? 0) + 1,
    resetAt: budget?.resetAt ?? now + 60000,
  });
  try {
    const body = await readJson(request);
    const result = await lookupNppesOrganizationContacts(body, {
      signal: request.signal,
    });
    return Response.json({ ...result, traceId }, { status: 200, headers });
  } catch (caught) {
    const code = caught instanceof Error ? caught.message : "";
    if (code === "PUBLIC_CONTACTS_BODY_TOO_LARGE") return error(code, 413);
    if (
      code === "PUBLIC_CONTACTS_INPUT_INVALID" ||
      code === "PUBLIC_CONTACTS_JSON_INVALID"
    )
      return error(code, 400);
    return error("PUBLIC_CONTACTS_UPSTREAM_FAILED", 502);
  }
}

async function readJson(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES)
    throw new Error("PUBLIC_CONTACTS_BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("PUBLIC_CONTACTS_JSON_INVALID");
  let bytes = 0;
  let text = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("PUBLIC_CONTACTS_BODY_TOO_LARGE");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("PUBLIC_CONTACTS_JSON_INVALID");
  }
}
