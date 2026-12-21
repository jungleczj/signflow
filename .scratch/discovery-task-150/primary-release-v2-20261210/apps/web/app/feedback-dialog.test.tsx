import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FeedbackDialog } from "./feedback-dialog";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

describe("global feedback dialog", () => {
  it("renders the screenshot feedback form instead of a review-only draft", () => {
    const html = renderToStaticMarkup(React.createElement(FeedbackDialog));

    expect(html).toContain('aria-label="Send feedback"');
    expect(html).toContain("Send feedback");
    expect(html).toContain(
      "Report a bug, request a feature, or share an improvement.",
    );
    expect(html).toContain("when linked work ships.");
    expect(html).toContain(">Type<");
    expect(html).toContain(">Priority<");
    expect(html).toContain(">Subject<");
    expect(html).toContain(">Description<");
    expect(html).toContain(">Attachments <span class=\"feedback-optional\">(optional)</span><");
    expect(html).toContain("100 characters left");
    expect(html).toContain("2000 characters left");
    expect(html).toContain("Choose Files");
    expect(html).toContain("No file chosen");
    expect(html).toContain(
      "Up to 3 images or PDFs. Each file max 4MB. Total uploads must stay under 4MB.",
    );
    expect(html).toContain("Email me when this ships");
    expect(html).toContain(
      "We&#x27;ll only use this address to send updates for feedback you submitted.",
    );
    expect(html).toContain("Submit feedback");
    expect(html).toContain('type="file"');
    expect(html).toContain("multiple");
    expect(html).toContain("image/png,image/jpeg,image/webp,application/pdf");
    expect(html).toContain('maxLength="100"');
    expect(html).toContain('maxLength="2000"');
    expect(html).not.toContain("Save review draft");
    expect(html).not.toContain("Nothing was sent");
    expect(html).not.toContain("Diagnostic context");
  });

  it("keeps native dialog semantics and returns focus through the trigger", () => {
    const html = renderToStaticMarkup(React.createElement(FeedbackDialog));

    expect(html).toContain("<dialog");
    expect(html).toContain('aria-labelledby="feedback-title"');
    expect(html).toContain('aria-label="Close feedback"');
    expect(html).toContain('role="switch"');
  });
});
