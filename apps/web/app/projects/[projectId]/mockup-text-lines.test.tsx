import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MockupTextLineCard } from "./mockup-text-lines";
import { createTextLine } from "./mockup-text-lines-model";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("shows all three fabrication choices immediately after adding a line", () => {
  const html = renderToStaticMarkup(
    <MockupTextLineCard
      line={createTextLine("first")}
      index={0}
      count={1}
      signTypes={["Channel Letters", "Dimensional Letters"]}
      disabled={false}
      onChange={() => {}}
      onDelete={() => {}}
      onMove={() => {}}
      onDragLine={() => {}}
      onDropLine={() => {}}
    />,
  );
  expect(html).toContain("Primary");
  expect(html).toContain('aria-label="Line 1 text"');
  expect(html).toContain('aria-label="Line 1 sign type"');
  expect(html).toContain('aria-label="Line 1 font"');
  expect(html).toContain('aria-label="Line 1 outline"');
  expect(html).toContain('aria-label="Line 1 spacing"');
  expect(html).not.toContain("Select a sign type to see options");
  for (const control of ["lighting", "mount", "material"]) {
    expect(html).toContain(`aria-label="Line 1 ${control}"`);
  }
  expect(html).toContain('selected="">Halo<');
  expect(html).toContain('selected="">Flush Mount<');
  expect(html).toContain('selected="">Acrylic<');
  expect(html.match(/aria-pressed="/g)).toHaveLength(7);
  expect(html).toContain('aria-label="Delete line 1"');
});

it("keeps each line's typography and fabrication values in its controls", () => {
  const html = renderToStaticMarkup(
    <MockupTextLineCard
      line={{
        ...createTextLine("second"),
        text: "My sign & shop",
        signType: "Dimensional Letters",
        fontFamily: "Georgia",
        fontWeight: 700,
        outline: 2,
        spacing: 0.1,
        faceColor: "#12AB34",
      }}
      index={1}
      count={2}
      signTypes={["Channel Letters", "Dimensional Letters"]}
      disabled={false}
      onChange={() => {}}
      onDelete={() => {}}
      onMove={() => {}}
      onDragLine={() => {}}
      onDropLine={() => {}}
    />,
  );
  expect(html).toContain("My sign &amp; shop");
  expect(html).toContain("letter-spacing:0.1em");
  expect(html).toContain("font-weight:700");
  expect(html).toContain('value="#12AB34"');
  expect(html).not.toContain("Select a sign type to see options");
  expect(html).not.toContain(">Primary<");
});
