import { expect, test } from "playwright/test";
import { installTextFixture } from "./fixtures/mockup-text";

for (const refinementsBeforePass of [0, 1]) {
  test(`stops immediately after all checks pass with ${refinementsBeforePass} automatic refinements`, async ({
    page,
  }) => {
    const requests: string[] = [];
    const errors: string[] = [];
    let current = 83;
    const passed = () => current === 83 + refinementsBeforePass;
    page.on("pageerror", (error) => errors.push(error.message));
    await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
      socket.close(),
    );
    await page.addInitScript(() =>
      sessionStorage.setItem(
        "signflow:mockup-generation-pending:42:8:72:original",
        "83",
      ),
    );
    await installTextFixture(
      page,
      true,
      async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (!url.pathname.endsWith("/mockup/generation")) return false;
        if (req.method() === "GET") {
          await route.fulfill({
            json: {
              job: {
                id: String(current),
                status: passed() ? "SUCCEEDED" : "MANUAL_REVIEW",
                cleanupVersionId: null,
                dayUrl: `/api/projects/42/assets/${"d".repeat(64)}`,
                nightUrl: `/api/projects/42/assets/${"e".repeat(64)}`,
                nightView: true,
                artworkVersionId: "13",
                canRefine: true,
                autoRefine: !passed(),
                refinementRequired: { day: false, night: !passed() },
                renderedArtworkVersionIds: ["13"],
                renderedTextLineIds: [],
                errorCode: passed()
                  ? null
                  : "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
              },
            },
          });
        } else {
          expect(url.searchParams.get("automatic")).toBe("1");
          requests.push(url.searchParams.get("refine")!);
          current++;
          await route.fulfill({
            status: 202,
            json: { jobId: String(current), status: "QUEUED" },
          });
        }
        return true;
      },
      false,
    );
    const refine = page.getByRole("button", { name: "Refine", exact: true });
    await expect.poll(() => requests.length).toBe(refinementsBeforePass);
    await expect(refine).toBeEnabled();
    await expect(page.getByTestId("mockup-generation-overlay")).toHaveCount(0);
    await refine.click();
    await expect(
      page.getByText("Images are already perfect. No refinement needed."),
    ).toBeVisible();
    expect(requests).toHaveLength(refinementsBeforePass);
    expect(errors).toEqual([]);
  });
}

test("keeps review progress through three automatic refinements of unchanged loaded images", async ({
  page,
}) => {
  const day = `/api/projects/42/assets/${"d".repeat(64)}`;
  const night = `/api/projects/42/assets/${"e".repeat(64)}`;
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  let current = 83;
  let finishChild = false;
  await page.addInitScript(() => {
    if (sessionStorage.getItem("three-auto-fixture-started")) return;
    sessionStorage.setItem("three-auto-fixture-started", "1");
    sessionStorage.setItem(
      "signflow:mockup-generation-pending:42:8:72:original",
      "83",
    );
  });
  await installTextFixture(
    page,
    true,
    async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.pathname.endsWith("/mockup/generation")) {
        if (req.method() === "GET") {
          const running = current > 83 && !finishChild;
          await route.fulfill({
            json: {
              job: {
                id: String(current),
                status: running ? "RUNNING" : "MANUAL_REVIEW",
                cleanupVersionId: null,
                dayUrl: running ? null : day,
                nightUrl: running ? null : night,
                nightView: true,
                artworkVersionId: "13",
                canRefine: !running,
                autoRefine: !running && current < 86,
                refinementRequired: { day: false, night: true },
                renderedArtworkVersionIds: ["13"],
                renderedTextLineIds: [],
                errorCode:
                  current === 83
                    ? "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED"
                    : "MOCKUP_REFINEMENT_UNCHANGED",
              },
            },
          });
        } else {
          expect(url.searchParams.get("automatic")).toBe("1");
          expect(req.headers()["idempotency-key"]).toBe(
            `mockup-auto-refine-${current}`,
          );
          requests.push(url.searchParams.get("refine")!);
          current += 1;
          finishChild = false;
          await route.fulfill({
            status: 202,
            json: { jobId: String(current), status: "QUEUED" },
          });
        }
        return true;
      }
      return false;
    },
    false,
  );
  const overlay = page.getByTestId("mockup-generation-overlay");
  for (let attempt = 1; attempt <= 3; attempt++) {
    await expect.poll(() => requests.length).toBe(attempt);
    await expect(overlay).toBeVisible();
    finishChild = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
  }
  await expect(overlay).toHaveCount(0);
  await expect(
    page.getByText(
      "The best available images are kept. Some checks still need attention; you can continue with Refine.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Refine", exact: true }),
  ).toBeEnabled();
  expect(requests).toEqual(["83", "84", "85"]);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Refine", exact: true }),
  ).toBeEnabled();
  expect(requests).toHaveLength(3);
  expect(errors).toEqual([]);
});

test("cancels a running automatic refinement while retaining the loaded parent pair and review", async ({
  page,
}) => {
  const day = `/api/projects/42/assets/${"d".repeat(64)}`,
    night = `/api/projects/42/assets/${"e".repeat(64)}`;
  let child = false,
    cancelled = false,
    finished = false,
    automatic = 0;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "signflow:mockup-generation-pending:42:8:72:original",
      "83",
    ),
  );
  await installTextFixture(
    page,
    true,
    async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (!url.pathname.endsWith("/mockup/generation")) return false;
      if (req.method() === "GET") {
        await route.fulfill({
          json: {
            job: {
              id: child ? "84" : "83",
              status: child && !finished ? "RUNNING" : "MANUAL_REVIEW",
              cleanupVersionId: null,
              dayUrl: child && !finished ? null : day,
              nightUrl: child && !finished ? null : night,
              nightView: true,
              artworkVersionId: "13",
              canRefine: !child || finished,
              autoRefine: !child,
              cancelCandidateId: "c".repeat(32),
              refinementRequired: { day: false, night: true },
              renderedArtworkVersionIds: ["13"],
              renderedTextLineIds: [],
              errorCode: child
                ? "MOCKUP_REFINEMENT_UNCHANGED"
                : "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
            },
          },
        });
      } else if (url.searchParams.has("cancel")) {
        expect(url.searchParams.get("cancel")).toBe("84");
        expect(req.postDataJSON().candidateId).toBe("c".repeat(32));
        cancelled = true;
        await route.fulfill({ json: { jobId: "84", status: "RUNNING" } });
      } else {
        expect(url.searchParams.get("automatic")).toBe("1");
        automatic++;
        child = true;
        await route.fulfill({
          status: 202,
          json: { jobId: "84", status: "QUEUED" },
        });
      }
      return true;
    },
    false,
  );
  await expect.poll(() => automatic).toBe(1);
  const overlay = page.getByTestId("mockup-generation-overlay");
  await overlay.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(cancelled).toBe(true);
  await expect(overlay).toContainText("Finishing review");
  finished = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(overlay).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Refine", exact: true }),
  ).toBeEnabled();
  expect(automatic).toBe(1);
  expect(errors).toEqual([]);
});
