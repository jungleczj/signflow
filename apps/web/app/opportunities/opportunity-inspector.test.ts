import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { OpportunityInspector } from "./opportunity-inspector";

async function renderInspector(open: boolean) {
  const onClose = vi.fn();
  const html = renderToStaticMarkup(
    createElement(
      OpportunityInspector,
      {
        open,
        title: "Market & Co",
        onClose,
      },
      createElement(
        "section",
        { "aria-label": "Source details" },
        "A real source record",
      ),
    ),
  );
  return { html, onClose };
}

describe("Opportunity inspector modal boundary", () => {
  it("renders a named native dialog with an accessible close action and arbitrary child content", async () => {
    const { html } = await renderInspector(true);
    expect(html).toContain("<dialog");
    expect(html).toContain('aria-modal="true"');
    const label = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(label).toBeTruthy();
    expect(html).toContain(`id="${label}"`);
    expect(html).toContain("Market &amp; Co");
    expect(html).toContain('aria-label="Close opportunity details"');
    expect(html).toContain('aria-label="Source details"');
    expect(html).toContain("A real source record");
  });

  it.each([false, true])(
    "does not pre-open a non-modal dialog during SSR (open=%s)",
    async (open) => {
      const { html, onClose } = await renderInspector(open);
      const dialogTag = html.match(/<dialog[^>]*>/)?.[0];
      expect(dialogTag).toBeTruthy();
      expect(dialogTag).not.toMatch(/\sopen(?:=|\s|>)/);
      expect(onClose).not.toHaveBeenCalled();
    },
  );
});
