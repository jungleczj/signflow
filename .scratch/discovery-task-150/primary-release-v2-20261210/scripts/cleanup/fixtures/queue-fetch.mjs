// Preloaded only by CLI tests. All requests remain inside this process.
let requests = 0;
globalThis.fetch = async (input, init) => {
  requests += 1;
  const url = new URL(
    typeof input === "string" ? input : (input.url ?? input.href),
  );
  const body = JSON.parse(init.body);
  if (
    requests !== 1 ||
    url.pathname !== "/rest/v1/rpc/pending_cleanup_evaluation_jobs" ||
    init.method !== "POST" ||
    new Headers(init.headers).get("content-profile") !== "api" ||
    body.p_organization_id !== "1" ||
    body.p_actor_user_id !== "00000000-0000-4000-8000-000000000001" ||
    body.p_started_at !== process.env.CLEANUP_EVALUATION_STARTS_AT ||
    body.p_limit !== 10
  ) {
    throw new Error(
      "fixture forbids unscoped, repeated or non-discovery requests",
    );
  }
  switch (process.env.CLEANUP_FIXTURE_SCENARIO) {
    case "empty":
      return new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    case "transport":
      throw Object.assign(new TypeError("PRIVATE_FIXTURE_MESSAGE"), {
        cause: { code: "ENOTFOUND", hostname: "PRIVATE_FIXTURE_HOST" },
      });
    case "unknown-transport":
      throw Object.assign(new Error("PRIVATE_FIXTURE_MESSAGE"), {
        cause: { code: "PRIVATE_FIXTURE_CODE" },
      });
    case "http":
      return new Response(
        JSON.stringify({
          code: "42501",
          message: "PRIVATE_FIXTURE_MESSAGE",
          details: "PRIVATE_FIXTURE_DETAILS",
          hint: "PRIVATE_FIXTURE_HINT",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      );
    case "invalid":
      return new Response("[123]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    default:
      return new Response('["42"]', {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
  }
};
process.on("exit", () => {
  console.log(JSON.stringify({ fixtureRequests: requests }));
});
