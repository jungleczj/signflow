import { expect, type Page } from "playwright/test";
import type { ChecklistSnapshot } from "@signflow/workflow-core";
import { addCookieHeader, baseUrl } from "../helpers";

export async function openSurveyStatusFixture(
  page: Page,
  options: {
    checked?: readonly string[];
    canEdit?: boolean;
    signs?: number;
    readySigns?: boolean;
    saveDelayMs?: number;
    failSaves?: number;
    failReads?: boolean;
  } = {},
) {
  const labels = [
    ["facade_type", "Check facade type"],
    ["power_source", "Power Source"],
    ["width", "Width"],
  ] as const;
  let snapshot: ChecklistSnapshot = {
    projectId: "41",
    organizationId: "7",
    templateKey: "signage.pm.default",
    templateVersion: 1,
    canEdit: options.canEdit ?? true,
    items: labels.map(([key, label]) => ({
      key,
      label,
      answerType: "CHECK",
      checked: options.checked?.includes(key) ?? false,
      answered: options.checked?.includes(key) ?? false,
      version: options.checked?.includes(key) ? 1 : 0,
      savedAt: options.checked?.includes(key)
        ? "2026-10-03T00:00:00.000Z"
        : null,
    })),
  };
  let failures = options.failSaves ?? 0;
  const commands: unknown[] = [];
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=survey-status-local-fixture",
  );
  await page.route("**/api/**", (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route("https://www.google.com/maps/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<html><body>Local map surface</body></html>",
    }),
  );
  const signs = Array.from({ length: options.signs ?? 2 }, (_, index) => ({
    id: String(index + 8),
    organization_id: "7",
    name: `Fixture Sign ${index + 1}`,
    pin_label: `S${index + 1}`,
    color: "#22C55E",
    pin_shape: "WALL",
    border: true,
    placements: [],
  }));
  await page.route("**/api/projects/41", (route) =>
    route.fulfill({
      json: {
        workspace: {
          project: {
            id: "41",
            organization_id: "7",
            client_name: "Checklist Fixture Client",
            name: "Checklist Fixture Project",
            origin: "MANUAL",
            current_milestone: "details_complete",
            version: 1,
          },
          sites: [],
          maps: [],
          signs,
          contacts: [],
          surveyors: [],
          opportunityLinks: [],
          stageEvents: [],
        },
      },
    }),
  );
  await page.route("**/api/projects/41/mockup", (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: signs.map((sign, index) => {
            const photoId = String(100 + index);
            return {
              id: sign.id,
              name: sign.name,
              photos: options.readySigns
                ? [
                    {
                      id: photoId,
                      content_hash: `${index + 1}`.repeat(64),
                      mime_type: "image/png",
                      width_pixels: 1200,
                      height_pixels: 800,
                      created_at: "2026-10-06T00:00:00.000Z",
                    },
                  ]
                : [],
              measurements: options.readySigns
                ? [
                    {
                      id: String(200 + index),
                      photo_version_id: photoId,
                      accuracy: "CALIBRATION_REVIEW_REQUIRED",
                      pixels_per_inch: 10,
                      real_length_inches: 120,
                      verification_error_percent: null,
                      dimensionKind: "WIDTH",
                      coreMeasurement: true,
                      created_at: "2026-10-06T00:01:00.000Z",
                    },
                  ]
                : [],
              artworks: [],
              cleanups: [],
              concepts: [],
            };
          }),
        },
      },
    }),
  );
  if (options.readySigns) {
    await page.route("**/api/projects/41/survey-photos/*", (route) => {
      const snapshot = signs.map((sign, index) => {
        const id = String(100 + index);
        const contentHash = String(index + 1).repeat(64);
        return {
          id: sign.id,
          photos: [{
            id, originalPhotoVersionId: id, signId: sign.id, stateVersion: 1,
            original: { contentHash }, current: { contentHash }, note: "",
            measurements: [{
              key: "11111111-1111-4111-8111-111111111111", dimensionKind: "WIDTH",
              startX: 0, startY: 0.5, endX: 1, endY: 0.5,
              realLengthInches: 120, coreMeasurement: true, note: "",
            }],
          }],
        };
      });
      return route.fulfill({ json: { workspace: { projectId: "41", signs: snapshot } } });
    });
  }
  await page.route("**/api/projects/41/survey-checklist", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill(
        options.failReads
          ? {
              status: 503,
              json: { code: "CHECKLIST_UNAVAILABLE", traceId: "fixture-read" },
            }
          : { json: { snapshot, traceId: "fixture-read" } },
      );
      return;
    }
    const command = route.request().postDataJSON() as {
      itemKey: string;
      checked: boolean;
      expectedVersion: number;
    };
    commands.push({
      ...command,
      idempotencyKey: route.request().headers()["idempotency-key"],
    });
    if (options.saveDelayMs)
      await new Promise((resolve) => setTimeout(resolve, options.saveDelayMs));
    if (failures-- > 0) {
      await route.fulfill({
        status: 503,
        json: { code: "CHECKLIST_SAVE_UNAVAILABLE", traceId: "fixture-save" },
      });
      return;
    }
    const previous = snapshot.items.find(
      (item) => item.key === command.itemKey,
    )!;
    const item = {
      ...previous,
      checked: command.checked,
      answered: true,
      version: previous.version + 1,
      savedAt: "2026-10-03T00:00:00.000Z",
    };
    snapshot = {
      ...snapshot,
      items: snapshot.items.map((entry) =>
        entry.key === item.key ? item : entry,
      ),
    };
    await route.fulfill({
      json: {
        result: { projectId: "41", item, replayed: false },
        traceId: "fixture-save",
      },
    });
  });
  await page.goto(`${baseUrl}/projects/41`);
  await page
    .locator("#site-survey .reference-section-actions .button.primary")
    .click();
  await expect(page.getByTestId("project-survey-drilldown")).toBeVisible();
  return { commands, getSnapshot: () => snapshot };
}
