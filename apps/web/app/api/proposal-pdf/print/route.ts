import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { renderProposalPrintPdf } from "../../../../src/lib/proposal-pdf/server-print";
import { authRequestOrigin } from "../../../../src/lib/auth/request-origin";
import { readServerWorkspaceSession } from "../../../../src/lib/auth/server-workspace-access";

export const dynamic = "force-dynamic";

const MAX_HTML_LENGTH = 8_000_000;
const NO_STORE = { "cache-control": "private, no-store" };
const SAMPLE = `<!doctype html><html><head><style>
  @page { size: Letter; margin: 0 }
  main { font: 16px sans-serif; color: #222; padding: 24px }
  </style></head><body><main data-proposal-page>Print check
  <img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'%3E%3Crect width='4' height='4'/%3E%3C/svg%3E">
  </main></body></html>`;

// Never log a browser exception. It can contain request URLs, HTML or file paths.
function failureStage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("PROPOSAL_STYLES_MISSING")) return "styles";
  if (message.includes("PROPOSAL_IMAGE_MISSING")) return "images";
  if (message.includes("PROPOSAL_PDF_BROWSER_UNSUPPORTED"))
    return "architecture";
  if (message.includes("PROPOSAL_PDF_UNPACK_FAILED")) return "unpack";
  if (/browserType\.launch|PROPOSAL_PDF_LAUNCH_FAILED/.test(message))
    return "launch";
  if (/page\.goto|newPage|page\.route|PROPOSAL_PDF_NAVIGATION/.test(message))
    return "page";
  if (/page\.pdf|PROPOSAL_PDF_INVALID/.test(message)) return "pdf";
  return "render";
}

async function print(request: Request, html: string, check: boolean) {
  const traceId = crypto.randomUUID();
  const headers = { ...NO_STORE, "x-trace-id": traceId };
  try {
    const pdf = await renderProposalPrintPdf(html, authRequestOrigin(request));
    if (new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-")
      throw new Error("PROPOSAL_PDF_INVALID");
    if (check) return Response.json({ ok: true, traceId }, { headers });
    return new Response(pdf, {
      headers: { ...headers, "content-type": "application/pdf" },
    });
  } catch (error) {
    const stage = failureStage(error);
    console.error("proposal_pdf.render_failed", { traceId, stage, check });
    return Response.json(
      check
        ? { ok: false, stage, traceId }
        : { code: "PROPOSAL_PDF_RENDER_FAILED", traceId },
      { status: 503, headers },
    );
  }
}

// No product UI or user-provided document. Only a workspace administrator
// can run this fixed sample against the same renderer as an actual submission.
export async function GET(request: Request): Promise<Response> {
  const hidden = () => new Response(null, { status: 404, headers: NO_STORE });
  if (
    request.method !== "GET" ||
    new URL(request.url).searchParams.get("check") !== "1"
  )
    return hidden();
  const session = await readServerWorkspaceSession();
  if (session.access !== "MEMBER" || !session.capabilities?.manageOrganization)
    return hidden();
  return print(request, SAMPLE, true);
}

export async function POST(request: Request): Promise<Response> {
  const client = await createServerSupabaseClient();
  const { data, error } = await client.auth.getClaims();
  if (error || typeof data?.claims?.sub !== "string") {
    return Response.json(
      { code: "PROPOSAL_PDF_UNAUTHORIZED" },
      { status: 401, headers: NO_STORE },
    );
  }

  const payload = (await request.json().catch(() => null)) as {
    html?: unknown;
  } | null;
  const html = typeof payload?.html === "string" ? payload.html : "";
  if (!html || html.length > MAX_HTML_LENGTH) {
    return Response.json(
      { code: "PROPOSAL_PDF_INPUT_INVALID" },
      { status: 400, headers: NO_STORE },
    );
  }

  return print(request, html, false);
}
