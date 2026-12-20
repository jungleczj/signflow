import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "playwright/test";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";

const directory = resolve("apps/web/app/projects/[projectId]/mockups/new");
async function browserModule() {
  const javascript = (source: string) =>
    transpileModule(source, {
      compilerOptions: {
        module: ModuleKind.ES2022,
        target: ScriptTarget.ES2022,
      },
    }).outputText;
  const moduleUrl = (source: string) =>
    `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
  const model = moduleUrl(
    javascript(
      await readFile(resolve(directory, "proposal-details-model.ts"), "utf8"),
    ),
  );
  const cad = javascript(
    await readFile(resolve(directory, "proposal-cad-export.ts"), "utf8"),
  ).replace(/from ["']\.\/proposal-details-model["']/, `from "${model}"`);
  return moduleUrl(cad);
}

// Exercise the production raster decoder in Chromium. Both cards share one
// transparent composition, with deliberately different shapes in their crops.
async function installFixture(page: import("playwright/test").Page) {
  await page.route("https://cad.fixture/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>CAD crop fixture</title>",
    }),
  );
  await page.goto("https://cad.fixture/");
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 100;
    const context = canvas.getContext("2d")!;
    context.fillRect(10, 10, 40, 20);
    context.fillRect(70, 60, 10, 30);
    context.fillRect(90, 60, 10, 30);
    return new Promise<void>((complete) =>
      canvas.toBlob((blob) => {
        (window as unknown as { artwork: string }).artwork =
          URL.createObjectURL(blob!);
        complete();
      }, "image/png"),
    );
  });
}

test("CAD traces each saved text card crop at its confirmed dimensions", async ({
  page,
}) => {
  await installFixture(page);
  const report = await page.evaluate(
    async (url) => {
      const cad = await import(url);
      const artworkUrl = (window as unknown as { artwork: string }).artwork;
      const props = {
        signName: "Two text cards",
        signType: "Channel Letters",
        accuracy: "FIELD_CALIBRATED",
        widthInches: 40,
        heightInches: 20,
        artworkUrl,
      };
      const first = await cad.readArtworkSegments(
        props,
        { x: 0, y: 0, width: 40, height: 20 },
        undefined,
        { left: 0, top: 0, width: 0.5, height: 0.4 },
      );
      const second = await cad.readArtworkSegments(
        props,
        { x: 100, y: 0, width: 30, height: 30 },
        undefined,
        { left: 0.5, top: 0.5, width: 0.5, height: 0.5 },
      );
      const independentAxes = await cad.readArtworkSegments(
        props,
        { x: 0, y: 0, width: 80, height: 12 },
        undefined,
        { left: 0, top: 0, width: 0.5, height: 0.4 },
      );
      const bounds = (
        segments: { x1: number; x2: number; y1: number; y2: number }[],
      ) => ({
        left: Math.min(...segments.flatMap((line) => [line.x1, line.x2])),
        right: Math.max(...segments.flatMap((line) => [line.x1, line.x2])),
        bottom: Math.min(...segments.flatMap((line) => [line.y1, line.y2])),
        top: Math.max(...segments.flatMap((line) => [line.y1, line.y2])),
      });
      return {
        first: { count: first.length, bounds: bounds(first) },
        second: { count: second.length, bounds: bounds(second) },
        independentAxes: bounds(independentAxes),
      };
    },
    await browserModule(),
  );
  expect(report.first.count).toBe(20);
  expect(report.second.count).toBe(60);
  expect(report.first.bounds).toEqual({
    left: 0,
    right: 40,
    bottom: 0,
    top: 20,
  });
  expect(report.second.bounds.left).toBe(100);
  expect(report.second.bounds.right).toBe(130);
  expect(report.second.bounds.bottom).toBe(0);
  expect(report.second.bounds.top).toBeCloseTo(30, 10);
  expect(report.independentAxes).toEqual({
    left: 0,
    right: 80,
    bottom: 0,
    top: 12,
  });
});

test("the actual multi-card DXF download keeps each crop inside its own FRONT outline", async ({
  page,
}) => {
  await installFixture(page);
  const downloadReady = page.waitForEvent("download");
  await page.evaluate(
    async (url) => {
      const cad = await import(url);
      const artworkUrl = (window as unknown as { artwork: string }).artwork;
      await cad.downloadProposalDxf({
        signName: "Two text cards",
        signType: "Channel Letters",
        accuracy: "FIELD_CALIBRATED",
        widthInches: 40,
        heightInches: 20,
        hasReferenceScale: true,
        elements: [
          {
            id: "text:first",
            label: "Line 1: A",
            widthInches: 40,
            heightInches: 20,
            artworkUrl,
            artworkCrop: { left: 0, top: 0, width: 0.5, height: 0.4 },
          },
          {
            id: "text:second",
            label: "Line 2: B",
            widthInches: 30,
            heightInches: 30,
            artworkUrl,
            artworkCrop: { left: 0.5, top: 0.5, width: 0.5, height: 0.5 },
          },
        ],
      });
    },
    await browserModule(),
  );
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe("two-text-cards-specification.dxf");
  const path = await download.path();
  expect(path).not.toBeNull();
  const dxf = await readFile(path!, "utf8");
  const lines = [
    ...dxf.matchAll(
      /0\nLINE\n8\n(ARTWORK|FRONT)\n10\n([^\n]+)\n20\n([^\n]+)\n30\n0\n11\n([^\n]+)\n21\n([^\n]+)/g,
    ),
  ].map(([, layer, x1, y1, x2, y2]) => ({
    layer,
    x1: Number(x1),
    y1: Number(y1),
    x2: Number(x2),
    y2: Number(y2),
  }));
  const first = lines.filter(
    (line) => line.layer === "ARTWORK" && line.x1 < 40,
  );
  const second = lines.filter(
    (line) => line.layer === "ARTWORK" && line.x1 >= 52,
  );
  expect(lines.filter((line) => line.layer === "FRONT")).toHaveLength(8);
  expect(first).toHaveLength(20);
  expect(second).toHaveLength(60);
  expect(first.every((line) => line.x1 === 0 && line.x2 === 40)).toBe(true);
  expect(Math.max(...first.map((line) => line.y1))).toBe(20);
  expect(Math.max(...second.flatMap((line) => [line.x1, line.x2]))).toBe(82);
  expect(Math.max(...second.map((line) => line.y1))).toBe(30);
  expect(dxf).not.toMatch(/NaN|Infinity|undefined/);
});

test("uncropped one-pixel artwork retains its full supplied height and invalid crops do not export neighbours", async ({
  page,
}) => {
  await installFixture(page);
  const result = await page.evaluate(
    async (url) => {
      const cad = await import(url);
      const canvas = document.createElement("canvas");
      canvas.width = 12;
      canvas.height = 1;
      canvas.getContext("2d")!.fillRect(0, 0, 12, 1);
      const artworkUrl = await new Promise<string>((complete) =>
        canvas.toBlob(
          (blob) => complete(URL.createObjectURL(blob!)),
          "image/png",
        ),
      );
      const props = { artworkUrl };
      const rect = { x: 0, y: 0, width: 12, height: 1 };
      const lines = await cad.readArtworkSegments(props, rect);
      const invalid = await cad.readArtworkSegments(props, rect, undefined, {
        left: 0.9,
        top: 0,
        width: 0.5,
        height: 1,
      });
      return { lines, invalid };
    },
    await browserModule(),
  );
  expect(result.lines).toEqual([
    { x1: 0, y1: 0, x2: 12, y2: 0 },
    { x1: 0, y1: 1, x2: 12, y2: 1 },
  ]);
  expect(result.invalid).toEqual([]);
});

test("CAD treats only zero alpha as empty, including at the extent", async ({
  page,
}) => {
  await installFixture(page);
  const spans = await page.evaluate(
    async (url) => {
      const cad = await import(url);
      const canvas = document.createElement("canvas");
      canvas.width = 6;
      canvas.height = 2;
      const context = canvas.getContext("2d")!;
      const data = context.createImageData(6, 2);
      for (let i = 0; i < 12; i++) {
        data.data.set([255, 255, 255, [1, 255, 16, 0, 255, 24][i % 6]!], i * 4);
      }
      context.putImageData(data, 0, 0);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((png) => resolve(png!)),
      );
      const artworkUrl = URL.createObjectURL(blob);
      const lines = await cad.readArtworkSegments(
        { artworkUrl },
        { x: 0, y: 0, width: 6, height: 2 },
      );
      URL.revokeObjectURL(artworkUrl);
      return lines.map(({ x1, x2 }: { x1: number; x2: number }) => [x1, x2]);
    },
    await browserModule(),
  );
  expect(spans).toEqual([
    [0, 3],
    [4, 6],
    [0, 3],
    [4, 6],
  ]);
});
