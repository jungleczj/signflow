import { createHash, randomBytes, randomUUID } from "node:crypto";

const salt = randomBytes(32);
const budgets = new Map<string, { count: number; until: number }>();
const MAX_BYTES = 65_536;

export async function handlePermitContactLookup(
  request: Request,
  dependencies: {
    lookup: (opportunities: unknown, signal: AbortSignal) => Promise<unknown>;
  },
) {
  const traceId = randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  const fail = (code: string, status: number) =>
    Response.json({ code, traceId }, { status, headers });
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("PERMIT_CONTACTS_ORIGIN_DENIED", 403);
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "application/json"
  )
    return fail("PERMIT_CONTACTS_JSON_REQUIRED", 415);
  const now = Date.now();
  for (const [key, value] of budgets)
    if (value.until <= now) budgets.delete(key);
  const source = (
    request.headers.get("x-forwarded-for")?.split(",")[0] ??
    request.headers.get("x-real-ip") ??
    "unknown"
  )
    .trim()
    .slice(0, 128);
  const key = createHash("sha256").update(salt).update(source).digest("hex");
  const budget = budgets.get(key);
  if ((budget?.count ?? 0) >= 10 || (!budget && budgets.size >= 1024))
    return fail("PERMIT_CONTACTS_RATE_LIMITED", 429);
  budgets.set(key, {
    count: (budget?.count ?? 0) + 1,
    until: budget?.until ?? now + 60_000,
  });
  try {
    const body = await readBody(request);
    if (
      !body ||
      typeof body !== "object" ||
      !Array.isArray((body as { opportunities?: unknown }).opportunities)
    )
      return fail("PERMIT_CONTACTS_INPUT_INVALID", 400);
    const opportunities = (body as { opportunities: unknown[] }).opportunities;
    if (opportunities.length > 20)
      return fail("PERMIT_CONTACTS_INPUT_INVALID", 400);
    const signal = AbortSignal.any([
      request.signal,
      AbortSignal.timeout(10_000),
    ]);
    const result = await dependencies.lookup(opportunities, signal);
    return Response.json({ ...(result as object), traceId }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "PERMIT_CONTACTS_BODY_TOO_LARGE") return fail(code, 413);
    if (
      code === "PERMIT_CONTACTS_INPUT_INVALID" ||
      code === "PERMIT_CONTACTS_JSON_INVALID"
    )
      return fail(code, 400);
    return fail("PERMIT_CONTACTS_UNAVAILABLE", 502);
  }
}

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES)
    throw new Error("PERMIT_CONTACTS_BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("PERMIT_CONTACTS_JSON_INVALID");
  let text = "",
    bytes = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        throw new Error("PERMIT_CONTACTS_BODY_TOO_LARGE");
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
    throw new Error("PERMIT_CONTACTS_JSON_INVALID");
  }
}
