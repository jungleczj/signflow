import { expect, type Page, type Route } from "playwright/test";
import { addCookieHeader, baseUrl } from "../helpers";
import { handleMockupTextPreparation } from "../../../apps/web/src/lib/projects/mockup-text-prepare";
const projectId = "42",
  signId = "8";
export async function installTextFixture(
  page: Page,
  withArtwork = false,
  intercept?: (route: Route) => Promise<boolean>,
  waitForEditable = true,
  generatedMockups: readonly Record<string, unknown>[] = [],
  generateMockups = true,
) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=text-preview-fixture",
  );
  const writes: string[] = [];
  await page.route("**/api/**", async (route) => {
    if (intercept && (await intercept(route))) return;
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (url.pathname.endsWith("/mockup/text-composition")) {
      const response = await handleMockupTextPreparation(
        new Request(request.url(), {
          method: "POST",
          body: request.postData(),
        }),
        projectId,
        {
          verifiedActorUserId: async () => "actor",
          findActiveMembership: async () => ({
            organizationId: "7",
            actorUserId: "actor",
            role: "owner",
          }),
          loadWorkspace: async () => ({
            projectId,
            organizationId: "7",
            signs: [
              {
                id: signId,
                name: "Main storefront",
                photos: [
                  {
                    id: "72",
                    content_hash: "a".repeat(64),
                    mime_type: "image/png",
                    width_pixels: 400,
                    height_pixels: 300,
                    created_at: "2026-11-01T00:00:00Z",
                  },
                ],
                artworks: [],
                measurements: [],
                cleanups: [],
                concepts: [],
              },
            ],
          }),
          downloadAsset: async () => new Blob(),
        },
      );
      await route.fulfill({
        status: response.status,
        contentType: "application/json",
        body: await response.text(),
      });
      return;
    }
    if (request.method() !== "GET") {
      writes.push(`${request.method()} ${url.pathname}`);
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ code: "TEXT_PREVIEW_BLOCKED_WRITE" }),
      });
    }
    if (url.pathname === `/api/projects/${projectId}`)
      return json({
        workspace: {
          project: {
            id: projectId,
            organization_id: "7",
            client_name: "Text preview fixture",
            name: "Text editing",
            notes: "",
            origin: "MANUAL",
            current_milestone: "details_complete",
            version: 1,
          },
          signs: [
            {
              id: signId,
              name: "Main storefront",
              color: "#0284c7",
              pin_shape: "WALL",
              pin_label: "S8",
              show_border: true,
            },
          ],
          sites: [],
          contacts: [],
          surveyors: [],
          maps: [],
          opportunityLinks: [],
          stageEvents: [],
        },
      });
    if (url.pathname === `/api/projects/${projectId}/mockup`)
      return json({
        workspace: {
          projectId,
          organizationId: "7",
          signs: [
            {
              id: signId,
              name: "Main storefront",
              photos: ["72", "73"].map((id, index) => ({
                id,
                cleanupSessionId: null,
                activeCleanupVersionId: null,
                content_hash: (index ? "b" : "a").repeat(64),
                mime_type: "image/svg+xml",
                width_pixels: 400,
                height_pixels: 300,
                created_at: `2026-11-01T00:0${index}:00Z`,
              })),
              measurements: [],
              artworks: withArtwork
                ? [
                    {
                      id: "13",
                      photo_version_id: "72",
                      content_hash: "c".repeat(64),
                      mime_type: "image/svg+xml",
                      width_pixels: 400,
                      height_pixels: 300,
                      created_at: "2026-11-01T00:00:00Z",
                    },
                  ]
                : [],
              cleanups: [],
              concepts: [],
              generatedMockups,
            },
          ],
        },
        capabilities: { generateMockups, imageCleanup: { available: true, code: "AVAILABLE" } },
      });
    if (url.pathname.endsWith("/mockup/generation")) return json({ job: null });
    if (url.pathname.endsWith("/mockup/cleanup-session"))
      return json({
        workspace: {
          projectId,
          organizationId: "7",
          signId,
          photoVersionId: url.searchParams.get("photoVersionId"),
          sourceCurrent: true,
          session: null,
          jobs: [],
          candidates: [],
          versions: [],
          capability: { available: true, code: "AVAILABLE" },
          operationCapabilities: {
            detect: { available: true, code: "AVAILABLE" },
            refine: { available: true, code: "AVAILABLE" },
          },
          writesApproved: true,
        },
      });
    if (url.pathname.includes("/assets/"))
      return route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#dedbd5"/><path d="M20 200V50H380V200M20 125H380M135 50V200M265 50V200" fill="none" stroke="#aaa69e" stroke-width="6"/></svg>',
      });
    return json({});
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
    { waitUntil: waitForEditable ? "load" : "domcontentloaded" },
  );
  if (waitForEditable) {
    await expect(
      page.getByRole("button", { name: "+ Add Line", exact: true }),
    ).toBeEnabled();
  }
  return writes;
}

export const textInput = (page: Page, line = 1) =>
  page.getByRole("textbox", { name: `Line ${line} text`, exact: true });
