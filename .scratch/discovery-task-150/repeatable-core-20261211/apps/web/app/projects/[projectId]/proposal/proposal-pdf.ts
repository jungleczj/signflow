import { buildProposalPrintHtml } from "../../../../src/lib/proposal-pdf/print-payload";

/**
 * Freeze the currently rendered Proposal pages through the server-side print
 * engine. This is the same pipeline as Export PDF: real browser layout + print
 * CSS, not a canvas screenshot.
 */
export async function captureProposalPdf(
  root: HTMLElement,
): Promise<ArrayBuffer> {
  const html = await buildProposalPrintHtml(root);
  const response = await fetch("/api/proposal-pdf/print", {
    body: JSON.stringify({ html }),
    cache: "no-store",
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      code?: string;
    } | null;
    throw new Error(payload?.code ?? "PROPOSAL_PDF_RENDER_FAILED");
  }
  return response.arrayBuffer();
}
