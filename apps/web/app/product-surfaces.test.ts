import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const surfaces = [
  ["dashboard", "./dashboard/page.tsx", "Dashboard"],
  ["artwork", "./artwork/page.tsx", "Artwork"],
  ["proposal templates", "./proposal-templates/page.tsx", "Templates"],
  ["settings", "./settings/page.tsx", "Settings"],
] as const;

describe("Signflow product surfaces", () => {
  it("keeps framework development chrome out of prototype screenshots", async () => {
    const config = await readFile(
      new URL("../next.config.ts", import.meta.url),
      "utf8",
    );
    expect(config).toContain("devIndicators: false");
  });

  it.each(surfaces)(
    "renders the %s route inside the shared shell",
    async (_name, file, label) => {
      const routeSource = await readFile(
        new URL(file, import.meta.url),
        "utf8",
      );
      const source =
        file === "./dashboard/page.tsx"
          ? routeSource +
            (await readFile(
              new URL("./dashboard/dashboard-home.tsx", import.meta.url),
              "utf8",
            ))
          : file === "./artwork/page.tsx"
            ? routeSource +
              (await readFile(
                new URL("./artwork/artwork-library.tsx", import.meta.url),
                "utf8",
              ))
            : routeSource;

      expect(source).toContain("<ApplicationShell");
      expect(source).toContain(
        `active=\"${file.split("/")[1]}\"`.replace(
          "proposal-templates",
          "templates",
        ),
      );
      expect(source).toContain(label);
    },
  );

  it("keeps review surfaces free of customer fixtures and recording artifacts", async () => {
    const source = (
      await Promise.all(
        surfaces.map(([, file]) =>
          readFile(new URL(file, import.meta.url), "utf8"),
        ),
      )
    ).join("\n");

    expect(source).not.toMatch(/Vuely|Loom|recording bar|presenter-webcam/i);
    expect(source).not.toMatch(/xfinity|StudioFlow|Hawthorn|Backer/i);
  });
});
