import { describe, expect, it } from "vitest";

import {
  createTextLine,
  moveTextLine,
  readTextLines,
  TEXT_DISPLAY_FONT_FAMILIES,
  TEXT_FONT_FAMILIES,
  textLinesStorageKey,
  type TextLine,
} from "./mockup-text-lines-model";

const storedLine = {
  id: "line-1",
  text: "My sign & shop",
  signType: "Dimensional Letters",
  fontFamily: "Georgia",
  fontWeight: 700,
  outline: 2,
  spacing: 0.1,
  lighting: "Non-illuminated",
  mount: "Backer Mount",
  material: "Aluminum",
  faceColor: "#12AB34",
  returnColor: "#000000",
  ledColor: "#FFFFFF",
};

function storageWith(value: unknown): Pick<Storage, "getItem"> {
  return { getItem: () => JSON.stringify(value) };
}

describe("Mockup text line drafts", () => {
  it("offers the five bundled display fonts and restores their exact names", () => {
    const displayFonts = [
      "Anton",
      "Bebas Neue",
      "Lobster",
      "Pacifico",
      "Alfa Slab One",
    ];
    expect(TEXT_DISPLAY_FONT_FAMILIES).toEqual(displayFonts);
    expect(TEXT_FONT_FAMILIES).toEqual([
      "Inter",
      "Arial",
      "Georgia",
      ...displayFonts,
    ]);
    for (const fontFamily of displayFonts) {
      const saved = { ...storedLine, fontFamily, fontWeight: 400 };
      expect(readTextLines(storageWith([saved]), "draft-key")).toEqual([saved]);
    }
  });

  it("starts a new line without an assumed sign type or fabrication change", () => {
    expect(createTextLine("new-line")).toEqual({
      id: "new-line",
      text: "",
      signType: null,
      fontFamily: "Inter",
      fontWeight: 400,
      outline: 0,
      spacing: 0,
      lighting: "Halo",
      mount: "Flush Mount",
      material: "Acrylic",
      faceColor: "#F4F0E6",
      returnColor: "#000000",
      ledColor: "#FFFFFF",
    });
  });

  it("keeps delimiter-containing project, sign and photo scopes distinct", () => {
    expect(textLinesStorageKey("a:b", "c", "d/e")).toBe(
      "signflow:mockup-text-lines:a%3Ab:c:d%2Fe",
    );
    expect(textLinesStorageKey("a:b", "c", "d/e")).not.toBe(
      textLinesStorageKey("a", "b:c", "d/e"),
    );
    expect(textLinesStorageKey("a", "b", "photo-1")).not.toBe(
      textLinesStorageKey("a", "b", "photo-2"),
    );
  });

  it("restores line styling and drops unknown properties before returning it", () => {
    const restored = readTextLines(
      storageWith([{ ...storedLine, position: "fixed", css: "url(evil)" }]),
      "draft-key",
    );
    expect(restored).toEqual([storedLine]);
    expect(restored[0]).not.toHaveProperty("css");
  });

  it("restores empty new lines and exact numeric range boundaries", () => {
    expect(
      readTextLines(
        storageWith([
          createTextLine("empty"),
          { ...storedLine, id: "minimum", outline: 0, spacing: -0.05 },
          { ...storedLine, id: "maximum", outline: 10, spacing: 0.15 },
        ]),
        "draft-key",
      ).map((line) => [line.id, line.outline, line.spacing]),
    ).toEqual([
      ["empty", 0, 0],
      ["minimum", 0, -0.05],
      ["maximum", 10, 0.15],
    ]);
  });

  it.each([
    { fontFamily: "Roboto" },
    { fontFamily: "Arial; background: url(https://invalid.test)" },
    { fontWeight: 450 },
    { fontWeight: "700" },
    { outline: -1 },
    { outline: 11 },
    { outline: "2" },
    { spacing: -0.051 },
    { spacing: 0.151 },
    { faceColor: "red" },
    { returnColor: "url(https://invalid.test)" },
    { ledColor: "#123" },
    { signType: "Unknown sign" },
    { lighting: "Invalid lighting" },
    { mount: "Invalid mount" },
    { material: "Invalid material" },
    { text: "x".repeat(201) },
    { text: 123 },
    { id: "" },
  ])("ignores an unsafe or malformed line: %j", (invalid) => {
    expect(
      readTextLines(
        storageWith([{ ...storedLine, ...invalid }, storedLine]),
        "draft-key",
      ),
    ).toEqual([storedLine]);
  });

  it("does not restore non-finite numeric values or partial records", () => {
    const infiniteOutline = JSON.stringify(storedLine).replace(
      '"outline":2',
      '"outline":1e309',
    );
    expect(
      readTextLines(
        { getItem: () => `[${infiniteOutline}, {"id":"partial"}]` },
        "draft-key",
      ),
    ).toEqual([]);
  });

  it("keeps the first unique line and limits restored drafts to twenty lines", () => {
    const values = Array.from({ length: 25 }, (_, index) => ({
      ...storedLine,
      id: `line-${index}`,
    }));
    const restored = readTextLines(
      storageWith([null, "invalid", values[0], values[0], ...values.slice(1)]),
      "draft-key",
    );
    expect(restored).toHaveLength(20);
    expect(restored.map((line) => line.id)).toEqual(
      Array.from({ length: 20 }, (_, index) => `line-${index}`),
    );
  });

  it("accepts the maximum text length without changing user content", () => {
    const text = "x".repeat(200);
    expect(
      readTextLines(storageWith([{ ...storedLine, text }]), "draft-key")[0]
        ?.text,
    ).toBe(text);
  });

  it("returns an empty draft when storage is missing, corrupt or unavailable", () => {
    const unavailable = {
      getItem: () => {
        throw new Error("Storage is unavailable");
      },
    };
    for (const storage of [
      null,
      { getItem: () => null },
      { getItem: () => "not json" },
      storageWith({ lines: [storedLine] }),
      unavailable,
    ]) {
      expect(readTextLines(storage, "draft-key")).toEqual([]);
    }
  });

  it("moves one line while preserving every other line and the original array", () => {
    const lines: TextLine[] = [
      createTextLine("first"),
      createTextLine("second"),
      createTextLine("third"),
    ];
    const moved = moveTextLine(lines, "third", 0);
    expect(moved.map((line) => line.id)).toEqual(["third", "first", "second"]);
    expect(lines.map((line) => line.id)).toEqual(["first", "second", "third"]);
    expect(moved[0]).toBe(lines[2]);
    expect(moveTextLine(lines, "first", 99).map((line) => line.id)).toEqual([
      "second",
      "third",
      "first",
    ]);
    expect(moveTextLine(lines, "third", -1).map((line) => line.id)).toEqual([
      "third",
      "first",
      "second",
    ]);
  });

  it("preserves line order for missing line ids or invalid drop targets", () => {
    const lines = [createTextLine("first"), createTextLine("second")];
    expect(moveTextLine(lines, "missing", 0)).toEqual(lines);
    expect(moveTextLine(lines, "second", Number.NaN)).toEqual(lines);
    expect(moveTextLine(lines, "second", 0.5)).toEqual(lines);
  });
});
