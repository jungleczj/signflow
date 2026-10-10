import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { MockupEditor, gridLabel } from "./mockup-editor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("provides a direct back link from New Mockup to its Project", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupEditor, {
      projectId: "41",
      signId: "7",
      access: "MEMBER",
      accountIdentity: null,
    }),
  );

  expect(html).toContain('href="/projects/41?stage=mockups"');
  expect(html).toContain("← Back to Project");
});

it("keeps the grid badge fixed regardless of the selected display unit", () => {
  expect(gridLabel(true)).toBe("1ft grid");
  expect(gridLabel(false)).toBe("VISUAL_ONLY · No scale");
});
