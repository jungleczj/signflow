import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { ArtworkLibraryPickerDialog } from "./artwork-library-picker-dialog";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("renders a searchable from-library dialog before items load", () => {
  const html = renderToStaticMarkup(
    React.createElement(ArtworkLibraryPickerDialog, {
      onClose: () => undefined,
      onPick: () => undefined,
    }),
  );

  expect(html).toContain("<dialog");
  expect(html).toContain("From Library");
  expect(html).toContain("Choose an image from your artwork library.");
  expect(html).toContain('aria-label="Search artwork library"');
  expect(html).toContain('aria-label="Close artwork library"');
  expect(html).toContain("Loading artwork library…");
});
