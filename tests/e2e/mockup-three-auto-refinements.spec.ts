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
    await expect(page.getByText(/The best available images are kept/)).toHaveCount(0);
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
  const start = new Date("2026-12-01T10:00:00Z");
  await page.clock.install({ time: start });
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
  const reminder = page.getByText(/The best available images are kept/);
  for (let attempt = 1; attempt <= 3; attempt++) {
    await expect.poll(() => requests.length).toBe(attempt);
    await expect(overlay).toBeVisible();
    await expect(reminder).toHaveCount(0);
    // Pause only for the last response, after workspace hydration and image load.
    if (attempt === 3) {
      const now = await page.evaluate(() => Date.now());
      await page.clock.pauseAt(new Date(now + 1_000));
    }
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
  await expect(reminder).toBeInViewport();
  await page.clock.fastForward(2999);
  await expect(reminder).toBeVisible();
  await page.clock.fastForward(1);
  await expect(reminder).toHaveCount(0);
  await page.clock.resume();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Refine", exact: true }),
  ).toBeEnabled();
  await expect(reminder).toHaveCount(0);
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
  await expect(page.getByText(/The best available images are kept/)).toHaveCount(0);
  expect(automatic).toBe(1);
  expect(errors).toEqual([]);
});

test("recovers a running mockup without session storage and continues only the unfinished review", async ({
  page,
}) => {
  const day = `/api/projects/42/assets/${"d".repeat(64)}`;
  const night = `/api/projects/42/assets/${"e".repeat(64)}`;
  const reads: string[] = [],
    posts: string[] = [];
  let finish = false;
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  await installTextFixture(
    page,
    true,
    async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (!url.pathname.endsWith("/mockup/generation")) return false;
      if (req.method() === "GET") {
        const id = url.searchParams.get("jobId");
        if (!id) {
          await route.fulfill({ json: { job: null } });
          return true;
        }
        reads.push(id);
        const running = id === "84" && !finish;
        const passed = id === "85";
        await route.fulfill({
          json: {
            job: {
              id,
              status: running
                ? "RUNNING"
                : passed
                  ? "SUCCEEDED"
                  : "MANUAL_REVIEW",
              dayUrl: running ? null : day,
              nightUrl: running ? null : night,
              nightView: true,
              artworkVersionId: "13",
              cleanupVersionId: null,
              autoRefine: !running && !passed,
              canRefine: !running,
              refinementRequired: { day: false, night: !passed },
              errorCode:
                running || passed
                  ? null
                  : "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
            },
          },
        });
      } else {
        posts.push(url.search);
        await route.fulfill({
          status: 202,
          json: { jobId: "85", status: "QUEUED" },
        });
      }
      return true;
    },
    false,
    [
      {
        photoVersionId: "72",
        activeCleanupVersionId: null,
        latestJobId: "84",
        latestStatus: "RUNNING",
        latestCreatedAt: "2026-12-14T00:00:00Z",
        currentJobId: null,
        currentCleanupVersionId: null,
        currentAt: null,
        dayAsset: null,
        nightAsset: null,
      },
      {
        photoVersionId: "73",
        activeCleanupVersionId: null,
        latestJobId: "86",
        latestStatus: "QUEUED",
        latestCreatedAt: "2026-12-14T00:00:00Z",
        currentJobId: null,
        currentCleanupVersionId: null,
        currentAt: null,
        dayAsset: null,
        nightAsset: null,
      },
    ],
  );
  const overlay = page.getByTestId("mockup-generation-overlay");
  await expect.poll(() => reads.includes("84")).toBe(true);
  await expect(overlay).toBeVisible();
  expect(posts).toEqual([]);
  finish = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => reads.includes("85")).toBe(true);
  await expect(overlay).toHaveCount(0);
  expect(reads).not.toContain("86");
  expect(posts).toEqual(["?refine=84&automatic=1"]);
});

test("reloading an automatic refinement reloads the parent pair before allowing Cancel", async ({
  page,
}) => {
  const day = `/api/projects/42/assets/${"d".repeat(64)}`;
  const night = `/api/projects/42/assets/${"e".repeat(64)}`;
  let started = false,
    cancelled = false,
    reloading = false;
  let releaseNight!: () => void;
  const waiting = new Promise<void>((resolve) => {
    releaseNight = resolve;
  });
  const posts: string[] = [];
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  await page.addInitScript(() => {
    const key = "signflow:mockup-generation-pending:42:8:72:original";
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, "83");
  });
  await installTextFixture(
    page,
    true,
    async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (reloading && url.pathname === night) {
        await waiting;
        await route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"/>',
        });
        return true;
      }
      if (!url.pathname.endsWith("/mockup/generation")) return false;
      if (req.method() === "GET") {
        const child = url.searchParams.get("jobId") === "84";
        const running = child && !cancelled;
        const eligible = !child && !started;
        await route.fulfill({
          json: {
            job: {
              id: child ? "84" : "83",
              status: running ? "RUNNING" : "MANUAL_REVIEW",
              cleanupVersionId: null,
              artworkVersionId: "13",
              nightView: true,
              dayUrl: running ? null : day,
              nightUrl: running ? null : night,
              canRefine: !running && (eligible || cancelled),
              autoRefine: eligible,
              ...(eligible ? { cancelCandidateId: "c".repeat(32) } : {}),
              refinementRequired: { day: false, night: true },
              errorCode: running
                ? null
                : child
                  ? "MOCKUP_REFINEMENT_UNCHANGED"
                  : "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
            },
          },
        });
      } else {
        posts.push(url.search);
        if (url.searchParams.has("cancel")) {
          expect(req.postDataJSON().candidateId).toBe("c".repeat(32));
          cancelled = true;
        } else started = true;
        await route.fulfill({
          status: 202,
          json: { jobId: "84", status: "RUNNING" },
        });
      }
      return true;
    },
    false,
  );
  const overlay = page.getByTestId("mockup-generation-overlay");
  const cancel = overlay.getByRole("button", { name: "Cancel", exact: true });
  await expect(cancel).toBeVisible();
  reloading = true;
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(overlay).toBeVisible();
  await expect(cancel).toHaveCount(0);
  releaseNight();
  await expect(cancel).toBeVisible();
  await cancel.click();
  await expect.poll(() => cancelled).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(overlay).toHaveCount(0);
  expect(posts).toEqual(["?refine=83&automatic=1", "?cancel=84"]);
});

test("a read-only workspace cannot start a generation or an automatic refinement", async ({ page }) => {
  const writes: string[] = [];
  await page.routeWebSocket(/example\.supabase\.co/, (socket) => socket.close());
  await page.addInitScript(() =>
    sessionStorage.setItem("signflow:mockup-generation-pending:42:8:72:original", "83"),
  );
  await installTextFixture(page, true, async (route) => {
    const req = route.request();
    if (!new URL(req.url()).pathname.endsWith("/mockup/generation")) return false;
    if (req.method() !== "GET") writes.push(req.method());
    await route.fulfill({ json: { job: {
      id: "83", status: "MANUAL_REVIEW", cleanupVersionId: null,
      dayUrl: `/api/projects/42/assets/${"d".repeat(64)}`,
      nightUrl: `/api/projects/42/assets/${"e".repeat(64)}`,
      nightView: true, artworkVersionId: "13", canRefine: true, autoRefine: true,
      refinementRequired: { day: false, night: true },
      errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
    } } });
    return true;
  }, false, [], false);
  await expect(page.getByText(/cannot generate mockups/)).toBeVisible();
  const after = page.getByAltText("After cleanup", { exact: true });
  await expect(after).toHaveAttribute("src", /e{64}/);
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(after).toHaveAttribute("src", /d{64}/);
  await expect(after).toBeVisible();
  await expect(page.getByRole("button", { name: "Refine", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^(Update|Generate) Mockup$/ })).toBeDisabled();
  await expect(page.getByTestId("mockup-generation-overlay")).toHaveCount(0);
  expect(writes).toEqual([]);
});
