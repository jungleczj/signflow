import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { ProjectBackLink } from "./project-workspace";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("offers Project Details a keyboard-accessible route to its Projects parent", () => {
  const html = renderToStaticMarkup(React.createElement(ProjectBackLink));

  expect(html).toContain('href="/projects"');
  expect(html).toContain("← Back to Projects");
  expect(html).toContain('class="back-link"');
});
