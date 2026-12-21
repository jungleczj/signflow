import { expect, test } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

test("each Sign can independently toggle its map outline in New Project", async ({ page }) => {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=g2-local-ui-fixture",
  );
  await page.goto(`${baseUrl}/projects/new`);
  await page.getByLabel("Project Address", { exact: false }).fill("100 Congress Avenue, Austin, TX 78701");
  await expect(page.locator(".sign-map-palette")).toBeVisible();

  await page.locator(".project-map-canvas").evaluate((element) => element.scrollIntoView({ block: "center" }));
  await page.getByRole("button", { name: "Focus Sign 1" }).dblclick();
  for (const name of ["Sign 1", "Sign 2", "Sign 3"]) {
    if (name !== "Sign 1") {
      await page.getByRole("button", { name: "Add Sign", exact: true }).click();
    }
    const outline = page.getByRole("switch", { name: `Hide outline for ${name}` });
    await expect(outline).toHaveAttribute("aria-checked", "true");
    await outline.click();
    await expect(page.getByRole("switch", { name: `Show outline for ${name}` })).toHaveAttribute("aria-checked", "false");
    await page.getByLabel(`Sign name for ${name}`).press("Enter");
    if (name !== "Sign 1") {
      await page.locator(".project-map-canvas").click({ position: { x: 500, y: name === "Sign 2" ? 260 : 320 } });
      await expect(page.getByRole("button", { name: `${name} pin` }).locator(".sign-map-pin-marker")).toHaveAttribute("data-border", "false");
    }
  }
});

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]) {
test(`later persisted Signs save independent outline changes in Project Details at ${viewport.width}px`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=g2-local-ui-fixture",
  );
  const projectId = "46";
  let version = 1;
  const outlines = new Map([["8", true], ["9", true], ["10", true]]);
  const saved: Array<{ signId: string; border: boolean }> = [];
  const workspace = () => ({
    project: {
      id: projectId,
      organization_id: "7",
      client_name: "Northstar Dental Group",
      name: "Three sign project",
      notes: "",
      origin: "MANUAL",
      current_milestone: "details_complete",
      version,
    },
    sites: [{
      id: "1",
      organization_id: "7",
      address_line_1: "1840 Riverside Drive",
      city: "Austin",
      region: "TX",
      postal_code: "78741",
    }],
    contacts: [],
    surveyors: [],
    maps: [{ id: "1", organization_id: "7", label: "Satellite map", map_type: "SATELLITE" }],
    signs: [...outlines].map(([id, border], index) => ({
      id,
      organization_id: "7",
      name: `Sign ${index + 1}`,
      color: "#DC2626",
      pin_shape: "WALL",
      pin_label: `S${index + 1}`,
      border,
      placements: [{ id: `${20 + index}`, organization_id: "7", map_id: "1", x: 0.2 + index * 0.2, y: 0.5 }],
    })),
    opportunityLinks: [],
    stageEvents: [],
  });
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ workspace: workspace() }) });
  });
  await page.route(`**/api/projects/${projectId}/signs/*`, async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const signId = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    const input = route.request().postDataJSON() as { border: boolean; expectedVersion: number };
    expect(input.expectedVersion).toBe(version);
    outlines.set(signId, input.border);
    saved.push({ signId, border: input.border });
    version += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      result: { projectId, signId, resultingVersion: version, replayed: false },
    }) });
  });

  await page.goto(`${baseUrl}/projects/${projectId}`);
  await page.locator(".project-map-canvas").evaluate((element) => element.scrollIntoView({ block: "center" }));
  for (const name of ["Sign 2", "Sign 3"]) {
    if (viewport.width <= 390) {
      const edit = page.getByRole("button", { name: `Edit ${name}` });
      await edit.focus();
      await edit.press("Enter");
      const outline = page.getByRole("switch", { name: `Hide outline for ${name}` });
      await outline.focus();
      await outline.press("Space");
    } else {
      await page.getByRole("button", { name: `Focus ${name}` }).dblclick();
      await page.getByRole("switch", { name: `Hide outline for ${name}` }).click();
    }
    await expect(page.getByRole("button", { name: `${name} pin` }).locator(".sign-map-pin-marker")).toHaveAttribute("data-border", "false");
    await expect.poll(() => saved.some((item) => item.signId === (name === "Sign 2" ? "9" : "10") && item.border === false)).toBe(true);
    await page.getByLabel(`Sign name for ${name}`).press("Enter");
  }
  expect(outlines.get("8")).toBe(true);
  await page.reload();
  for (const name of ["Sign 2", "Sign 3"]) {
    await expect(page.getByRole("button", { name: `${name} pin` }).locator(".sign-map-pin-marker")).toHaveAttribute("data-border", "false");
  }
});
}
