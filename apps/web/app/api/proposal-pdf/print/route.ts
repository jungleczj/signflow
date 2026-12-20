import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { renderProposalPrintPdf } from "../../../../src/lib/proposal-pdf/server-print";
import { authRequestOrigin } from "../../../../src/lib/auth/request-origin";

export const dynamic = "force-dynamic";

const MAX_HTML_LENGTH = 8_000_000;

export async function POST(request: Request): Promise<Response> {
  const client = await createServerSupabaseClient();
  const { data, error } = await client.auth.getClaims();
  if (error || typeof data?.claims?.sub !== "string") {
    return Response.json(
      { code: "PROPOSAL_PDF_UNAUTHORIZED" },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }

  const payload = (await request.json().catch(() => null)) as {
    html?: unknown;
  } | null;
  const html = typeof payload?.html === "string" ? payload.html : "";
  if (!html || html.length > MAX_HTML_LENGTH) {
    return Response.json(
      { code: "PROPOSAL_PDF_INPUT_INVALID" },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }

  try {
    const pdf = await renderProposalPrintPdf(html, authRequestOrigin(request));
    return new Response(pdf, {
      headers: {
        "content-type": "application/pdf",
        "cache-control": "private, no-store",
      },
    });
  } catch {
    return Response.json(
      { code: "PROPOSAL_PDF_RENDER_FAILED" },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
}
