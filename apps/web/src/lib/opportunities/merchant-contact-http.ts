import { createHash, randomBytes, randomUUID } from "node:crypto";

const salt = randomBytes(32);
const budgets = new Map<string, { count: number; until: number }>();
const MAX_BODY_BYTES = 65_536;

function waitFor<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () =>
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

export async function handleMerchantContactLookup(
  request: Request,
  dependencies: {
    lookup: (input: unknown, signal: AbortSignal) => Promise<unknown>;
  },
): Promise<Response> {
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
    return fail("MERCHANT_CONTACTS_ORIGIN_DENIED", 403);
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "application/json"
  )
    return fail("MERCHANT_CONTACTS_JSON_REQUIRED", 415);
  const at = Date.now();
  for (const [key, value] of budgets)
    if (value.until <= at) budgets.delete(key);
  const source = (
    request.headers.get("x-forwarded-for")?.split(",")[0] ??
    request.headers.get("x-real-ip") ??
    "unknown"
  )
    .trim()
    .slice(0, 128);
  const key = createHash("sha256")
    .update("merchant-contacts:v1:")
    .update(new URL(request.url).pathname)
    .update(salt)
    .update(source)
    .digest("hex");
  const budget = budgets.get(key);
  if ((budget?.count ?? 0) >= 30 || (!budget && budgets.size >= 1024))
    return fail("MERCHANT_CONTACTS_RATE_LIMITED", 429);
  budgets.set(key, {
    count: (budget?.count ?? 0) + 1,
    until: budget?.until ?? at + 60_000,
  });
  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new DOMException("Merchant request deadline", "TimeoutError"),
      ),
    55_000,
  );
  timer.unref?.();
  const signal = AbortSignal.any([request.signal, controller.signal]);
  try {
    const body = await readBody(request, signal);
    if (
      !body ||
      typeof body !== "object" ||
      !Array.isArray((body as { opportunities?: unknown }).opportunities)
    )
      return fail("MERCHANT_CONTACTS_INPUT_INVALID", 400);
    const opportunities = (body as { opportunities: unknown[] }).opportunities;
    if (opportunities.length > 10)
      return fail("MERCHANT_CONTACTS_INPUT_INVALID", 400);
    signal.throwIfAborted();
    const result = await waitFor(
      dependencies.lookup(opportunities, signal),
      signal,
    );
    return Response.json({ ...(result as object), traceId }, { headers });
  } catch (error) {
    if (controller.signal.aborted)
      return fail("MERCHANT_CONTACTS_DEADLINE_EXCEEDED", 504);
    if (request.signal.aborted) return fail("MERCHANT_CONTACTS_CANCELLED", 408);
    const code = error instanceof Error ? error.message : "";
    if (code === "MERCHANT_CONTACTS_BODY_TOO_LARGE") return fail(code, 413);
    if (
      code === "MERCHANT_CONTACTS_INPUT_INVALID" ||
      code === "MERCHANT_CONTACTS_JSON_INVALID"
    )
      return fail(code, 400);
    if (code === "MERCHANT_CONTACTS_CAPACITY_LIMITED") return fail(code, 503);
    return fail("MERCHANT_CONTACTS_UNAVAILABLE", 502);
  } finally {
    clearTimeout(timer);
  }
}

async function readBody(
  request: Request,
  signal: AbortSignal,
): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    throw new Error("MERCHANT_CONTACTS_BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("MERCHANT_CONTACTS_JSON_INVALID");
  let bytes = 0,
    text = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const chunk = await waitFor(reader.read(), signal);
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BODY_BYTES)
        throw new Error("MERCHANT_CONTACTS_BODY_TOO_LARGE");
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("MERCHANT_CONTACTS_JSON_INVALID");
  }
}
