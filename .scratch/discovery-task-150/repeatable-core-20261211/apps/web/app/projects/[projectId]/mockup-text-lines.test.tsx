import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MockupTextLineCard } from "./mockup-text-lines";
import { createTextLine } from "./mockup-text-lines-model";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

type ButtonProps = {
  "aria-label"?: string;
  "aria-busy"?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
};

function findButton(
  node: React.ReactNode,
  label: string,
): React.ReactElement<ButtonProps> | undefined {
  if (!React.isValidElement<ButtonProps>(node)) return;
  if (node.type === "button" && node.props["aria-label"] === label) return node;
  for (const child of React.Children.toArray(node.props.children)) {
    const button = findButton(child, label);
    if (button) return button;
  }
}

function generateButton(
  props: Partial<React.ComponentProps<typeof MockupTextLineCard>> = {},
) {
  const card = MockupTextLineCard({
    line: { ...createTextLine("second"), text: "My sign" },
    index: 1,
    count: 2,
    signTypes: ["Channel Letters"],
    disabled: false,
    onChange: () => {},
    onDelete: () => {},
    onMove: () => {},
    onDragLine: () => {},
    onDropLine: () => {},
    onGenerateLine: () => {},
    ...props,
  });
  const button = findButton(card, "Generate mockup for line 2");
  expect(button).toBeDefined();
  return button!;
}

it("generates only the text line whose card button was clicked", () => {
  const generated: string[] = [];
  const button = generateButton({
    onGenerateLine: (lineId) => generated.push(lineId),
  });

  expect(button.props.children).toBe("Generate Mockup");
  expect(button.props.disabled).toBe(false);
  button.props.onClick?.();
  expect(generated).toEqual(["second"]);
});

it("disables line generation for blank text, disabled editing, or no handler", () => {
  for (const text of ["", "  \n\t"]) {
    expect(
      generateButton({ line: { ...createTextLine("second"), text } }).props
        .disabled,
    ).toBe(true);
  }
  expect(generateButton({ disabled: true }).props.disabled).toBe(true);
  expect(generateButton({ onGenerateLine: undefined }).props.disabled).toBe(
    true,
  );
});

it("marks the generating card busy and disables generation on every card", () => {
  const current = generateButton({ generatingLineId: "second" });
  expect(current.props["aria-busy"]).toBe(true);
  expect(current.props.disabled).toBe(true);

  const other = generateButton({ generatingLineId: "first" });
  expect(other.props["aria-busy"]).toBe(false);
  expect(other.props.disabled).toBe(true);
});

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
