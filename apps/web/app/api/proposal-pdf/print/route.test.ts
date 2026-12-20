import { afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  claims: vi.fn(),
  render: vi.fn(),
}));
vi.mock("../../../../src/lib/auth/server-workspace-access", () => ({
  readServerWorkspaceSession: mocks.session,
}));
vi.mock("../../../../src/lib/supabase/server", () => ({
  createServerSupabaseClient: () => ({ auth: { getClaims: mocks.claims } }),
}));
vi.mock("../../../../src/lib/proposal-pdf/server-print", () => ({
  renderProposalPrintPdf: mocks.render,
}));

const endpoint = "https://example.test/api/proposal-pdf/print";
const check = () => GET(new Request(endpoint + "?check=1&html=ignored"));
const post = () =>
  POST(
    new Request(endpoint, {
      method: "POST",
      body: JSON.stringify({ html: "<html>private</html>" }),
    }),
  );
const admin = { access: "MEMBER", capabilities: { manageOrganization: true } };
afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

it("hides the check from anonymous visitors, ordinary members and unrelated GETs", async () => {
  mocks.session
    .mockResolvedValueOnce({ access: "PUBLIC" })
    .mockResolvedValueOnce({
      access: "MEMBER",
      capabilities: { manageOrganization: false },
    });
  expect((await GET(new Request(endpoint))).status).toBe(404);
  expect((await check()).status).toBe(404);
  expect((await check()).status).toBe(404);
  expect(mocks.render).not.toHaveBeenCalled();
});

it("only prints a fixed sample for a verified administrator and discards the bytes", async () => {
  mocks.session.mockResolvedValue(admin);
  mocks.render.mockResolvedValue(
    new TextEncoder().encode("%PDF-1.7\nsample\n%%EOF").buffer,
  );
  const result = await check();
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(await result.json()).toMatchObject({ ok: true });
  expect(mocks.render).toHaveBeenCalledTimes(1);
  expect(mocks.render.mock.calls[0][0]).not.toContain("ignored");
  expect(mocks.render.mock.calls[0][0]).toContain("data-proposal-page");
});

it("keeps ordinary print failures generic and logs only a safe stage and trace", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.claims.mockResolvedValue({ data: { claims: { sub: "fixture" } } });
  mocks.render.mockRejectedValue(
    new Error("page.evaluate: PROPOSAL_STYLES_MISSING private"),
  );
  const response = await post();
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({
    code: "PROPOSAL_PDF_RENDER_FAILED",
  });
  expect(logged).toHaveBeenCalledWith(
    "proposal_pdf.render_failed",
    expect.objectContaining({
      stage: "styles",
      traceId: response.headers.get("x-trace-id"),
    }),
  );
  expect(JSON.stringify(logged.mock.calls)).not.toContain("private");
});

it("reports browser startup failure to admins without exposing browser output", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.session.mockResolvedValue(admin);
  mocks.render.mockRejectedValue(
    new Error("browserType.launch: libnss3.so private"),
  );
  const response = await check();
  expect(response.status).toBe(503);
  const payload = await response.json();
  expect(payload).toMatchObject({ ok: false, stage: "launch" });
  expect(JSON.stringify(payload)).not.toContain("private");
});

it("does not allow a public POST to render even a sample", async () => {
  mocks.claims.mockResolvedValue({ data: null, error: {} });
  expect((await post()).status).toBe(401);
  expect(mocks.render).not.toHaveBeenCalled();
});
